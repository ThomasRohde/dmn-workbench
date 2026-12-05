import{a as Ws}from"./lib-5RZPUWKH.js";var Hs=Ws((ft,Zn)=>{(function(D,xe){typeof ft=="object"&&typeof Zn<"u"?xe(ft):typeof define=="function"&&define.amd?define(["exports"],xe):(D=typeof globalThis<"u"?globalThis:D||self,xe(D["dockview-core"]={}))})(ft,function(D){if(Object.defineProperties(D,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}}),typeof document<"u"){let e=document.createElement("style");e.textContent=`.dv-drop-target-container {
  position: absolute;
  z-index: 9999;
  top: 0px;
  left: 0px;
  height: 100%;
  width: 100%;
  pointer-events: none;
  overflow: hidden;
  --dv-transition-duration: 300ms;
}
.dv-drop-target-container .dv-drop-target-anchor {
  position: relative;
  border: var(--dv-drag-over-border);
  background-color: var(--dv-drag-over-background-color);
  opacity: 1;
  /* GPU optimizations */
  will-change: transform, opacity;
  transform: translate3d(0, 0, 0);
  backface-visibility: hidden;
  contain: layout paint;
  transition: opacity var(--dv-transition-duration) ease-in, top var(--dv-transition-duration) ease-out, left var(--dv-transition-duration) ease-out, width var(--dv-transition-duration) ease-out, height var(--dv-transition-duration) ease-out;
}
.dv-drop-target {
  position: relative;
  --dv-transition-duration: 70ms;
}
.dv-drop-target > .dv-drop-target-dropzone {
  position: absolute;
  left: 0px;
  top: 0px;
  height: 100%;
  width: 100%;
  z-index: 1000;
  pointer-events: none;
}
.dv-drop-target > .dv-drop-target-dropzone > .dv-drop-target-selection {
  position: relative;
  box-sizing: border-box;
  height: 100%;
  width: 100%;
  border: var(--dv-drag-over-border);
  background-color: var(--dv-drag-over-background-color);
  transition: top var(--dv-transition-duration) ease-out, left var(--dv-transition-duration) ease-out, width var(--dv-transition-duration) ease-out, height var(--dv-transition-duration) ease-out, opacity var(--dv-transition-duration) ease-out;
  will-change: transform;
  pointer-events: none;
}
.dv-drop-target > .dv-drop-target-dropzone > .dv-drop-target-selection.dv-drop-target-top.dv-drop-target-small-vertical {
  border-top: 1px solid var(--dv-drag-over-border-color);
}
.dv-drop-target > .dv-drop-target-dropzone > .dv-drop-target-selection.dv-drop-target-bottom.dv-drop-target-small-vertical {
  border-bottom: 1px solid var(--dv-drag-over-border-color);
}
.dv-drop-target > .dv-drop-target-dropzone > .dv-drop-target-selection.dv-drop-target-left.dv-drop-target-small-horizontal {
  border-left: 1px solid var(--dv-drag-over-border-color);
}
.dv-drop-target > .dv-drop-target-dropzone > .dv-drop-target-selection.dv-drop-target-right.dv-drop-target-small-horizontal {
  border-right: 1px solid var(--dv-drag-over-border-color);
}

.dv-dnd-compass {
  z-index: 1001;
}

.dv-dnd-compass-cell {
  box-sizing: border-box;
  border-radius: 2px;
  border: 1px solid var(--dv-dnd-compass-color, #1f9cf0);
  background-color: var(--dv-dnd-compass-cell-color, rgba(31, 156, 240, 0.25));
}

.dv-dnd-compass-cell-edge {
  border-style: dashed;
  background-color: var(--dv-dnd-compass-edge-cell-color, rgba(31, 156, 240, 0.12));
}

.dv-dnd-compass-cell-active {
  background-color: var(--dv-dnd-compass-active-cell-color, rgba(31, 156, 240, 0.5));
  border-style: solid;
}

.dv-dnd-compass-edge-preview {
  z-index: 1000;
  box-sizing: border-box;
  background-color: var(--dv-drag-over-background-color);
  border: var(--dv-drag-over-border);
}
.dv-dragged {
  transform: translate3d(0px, 0px, 0px); /* forces tab to be drawn on a separate layer (see https://github.com/microsoft/vscode/issues/18733) */
}

/* Applied to the ghost tab clone during drag so it shows the same border as a focused tab */
.dv-tab-ghost-drag {
  position: relative;
}
.dv-tab-ghost-drag::after {
  position: absolute;
  content: "";
  height: 100%;
  width: 100%;
  top: 0px;
  left: 0px;
  pointer-events: none;
  outline: 1px solid var(--dv-tab-divider-color) !important;
  outline-offset: -1px;
  z-index: 5;
}

.dv-tab {
  flex-shrink: 0;
}
.dv-tab:focus-visible, .dv-tab:has(:focus-visible) {
  position: relative;
}
.dv-tab:focus-visible::after, .dv-tab:has(:focus-visible)::after {
  position: absolute;
  content: "";
  height: 100%;
  width: 100%;
  top: 0px;
  left: 0px;
  pointer-events: none;
  outline: 1px solid var(--dv-tab-divider-color) !important;
  outline-offset: -1px;
  z-index: 5;
}
.dv-tab.dv-tab-dragging .dv-default-tab-action {
  background-color: var(--dv-activegroup-visiblepanel-tab-color);
}
.dv-tab.dv-active-tab .dv-default-tab .dv-default-tab-action {
  visibility: visible;
}
.dv-tab.dv-inactive-tab .dv-default-tab .dv-default-tab-action {
  visibility: hidden;
}
.dv-tab.dv-inactive-tab .dv-default-tab:hover .dv-default-tab-action {
  visibility: visible;
}
@media (hover: none) {
  .dv-tab.dv-inactive-tab .dv-default-tab .dv-default-tab-action {
    visibility: visible;
  }
}
.dv-tab .dv-default-tab {
  position: relative;
  height: 100%;
  width: 100%;
  display: flex;
  align-items: center;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.dv-tab .dv-default-tab .dv-default-tab-content {
  flex-grow: 1;
  margin-inline-end: 4px;
}
.dv-tab .dv-default-tab .dv-default-tab-action {
  padding: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.dv-tab .dv-default-tab .dv-default-tab-action:hover {
  border-radius: 2px;
  background-color: var(--dv-icon-hover-background-color);
}
@media (pointer: coarse) {
  .dv-tab .dv-default-tab .dv-default-tab-action {
    padding: 8px;
  }
}
.dv-tabs-overflow-dropdown-default {
  height: 100%;
  box-sizing: border-box;
  color: var(--dv-activegroup-hiddenpanel-tab-color);
  margin: var(--dv-tab-margin);
  display: flex;
  align-items: center;
  flex-shrink: 0;
  padding: 0.25rem 0.5rem;
  cursor: pointer;
}
.dv-tabs-overflow-dropdown-default > span {
  padding-left: 0.25rem;
}
.dv-tabs-overflow-dropdown-default > svg {
  transform: rotate(90deg);
}
.dv-tabs-overflow-dropdown-default:hover {
  border-radius: 2px;
  background-color: var(--dv-icon-hover-background-color);
}
.dv-tabs-container {
  display: flex;
  position: relative;
  height: 100%;
  overflow: auto;
  scrollbar-width: thin;
  /**
   * Multi-row (wrapping) tabs. Inert until the \`MultiRowTabsModule\` toggles
   * \`.dv-tabs-container--wrap\` on this element (\`overflow.mode: 'wrap'\`):
   * tabs wrap onto multiple rows instead of clipping into the dropdown, and
   * the strip grows to fit (the header grows via the \`:has()\` rule in
   * tabsContainer.scss; the free header-aware content-sizing seam then shrinks
   * the content area to match). Restricted to horizontal headers in v1.
   */
}
.dv-tabs-container.dv-tabs-container--wrap:not(.dv-tabs-container-vertical) {
  flex-wrap: wrap;
  height: auto;
  overflow: visible;
  align-content: flex-start;
}
.dv-tabs-container.dv-tabs-container--wrap:not(.dv-tabs-container-vertical) .dv-tab {
  height: var(--dv-tabs-and-actions-container-height);
}
.dv-tabs-container.dv-tabs-container--wrap:not(.dv-tabs-container-vertical).dv-tabs-container--wrap-capped {
  max-height: calc(var(--dv-tabs-and-actions-container-height) * var(--dv-max-tab-rows));
  overflow: hidden;
}
.dv-tabs-container.dv-tabs-container--wrap:not(.dv-tabs-container-vertical) .dv-tab--reorder-before::after,
.dv-tabs-container.dv-tabs-container--wrap:not(.dv-tabs-container-vertical) .dv-tab--reorder-after::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  z-index: 10;
  pointer-events: none;
  background-color: var(--dv-drag-over-border-color);
}
.dv-tabs-container.dv-tabs-container--wrap:not(.dv-tabs-container-vertical) .dv-tab--reorder-before::after {
  left: 0;
}
.dv-tabs-container.dv-tabs-container--wrap:not(.dv-tabs-container-vertical) .dv-tab--reorder-after::after {
  right: 0;
}
.dv-tabs-container {
  /**
   * Multi-column (wrapping) tabs for a vertical (edge-group) header: the
   * mirror of the horizontal rule above with the axes swapped. The main axis
   * is vertical (bounded by the header height, so overflowing tabs wrap) and
   * the cross axis is horizontal (grows into additional columns). The header
   * grows in width via the \`:has()\` rule in tabsContainer.scss.
   *
   * Column flow direction under \`writing-mode: vertical-rl\` differs
   * between left and right header positions; this needs visual verification
   * in a real browser (jsdom lays out neither writing-mode nor flex-wrap).
   */
}
.dv-tabs-container.dv-tabs-container--wrap.dv-tabs-container-vertical {
  flex-wrap: wrap;
  width: auto;
  height: 100%;
  max-height: 100%;
  overflow: visible;
  align-content: flex-start;
}
.dv-tabs-container.dv-tabs-container--wrap.dv-tabs-container-vertical .dv-tab {
  width: var(--dv-tabs-and-actions-container-height);
  height: var(--dv-wrap-vertical-tab-height, auto);
}
.dv-tabs-container.dv-tabs-container--wrap.dv-tabs-container-vertical.dv-tabs-container--wrap-capped {
  max-width: calc(var(--dv-tabs-and-actions-container-height) * var(--dv-max-tab-rows));
  overflow: hidden;
}
.dv-tabs-container.dv-tabs-container--wrap.dv-tabs-container-vertical .dv-tab--reorder-before::after,
.dv-tabs-container.dv-tabs-container--wrap.dv-tabs-container-vertical .dv-tab--reorder-after::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  height: 2px;
  z-index: 10;
  pointer-events: none;
  background-color: var(--dv-drag-over-border-color);
}
.dv-tabs-container.dv-tabs-container--wrap.dv-tabs-container-vertical .dv-tab--reorder-before::after {
  top: 0;
}
.dv-tabs-container.dv-tabs-container--wrap.dv-tabs-container-vertical .dv-tab--reorder-after::after {
  bottom: 0;
}
.dv-tabs-container {
  /* GPU optimizations for smooth scrolling */
  will-change: scroll-position;
  transform: translate3d(0, 0, 0);
  /**
   * Stop scroll-chaining at the tab strip so that wheel / trackpad
   * overscroll past the strip's edges doesn't trigger the browser's
   * swipe-to-go-back-or-forward gesture (and doesn't scroll the page
   * either). \`contain\` keeps the native bounce visuals; \`none\` would
   * also disable them.
   */
  overscroll-behavior: contain;
  /**
   * Empty space between tabs (and the scrollbar lane) keeps pan-x so a
   * flick on those areas produces native momentum scroll. The tab and
   * chip elements themselves opt out (\`touch-action: none\`) so the
   * pointer drag source owns the gesture from pointerdown - a flick on
   * a tab or chip always becomes a drag, regardless of direction.
   */
  touch-action: pan-x;
}
.dv-tabs-container.dv-tabs-container-vertical {
  width: 100%;
  height: fit-content;
  max-height: 100%;
  writing-mode: vertical-rl;
  touch-action: pan-y;
}
.dv-tabs-container.dv-horizontal .dv-tab:not(:first-child)::before, .dv-tabs-container.dv-vertical .dv-tab:not(:first-child)::before {
  content: " ";
  position: absolute;
  top: 0;
  left: 0;
  z-index: 5;
  pointer-events: none;
  background-color: var(--dv-tab-divider-color);
}
.dv-tabs-container.dv-horizontal .dv-tab:not(:first-child)::before {
  width: 1px;
  height: 100%;
}
.dv-tabs-container.dv-vertical .dv-tab:not(:first-child)::before {
  width: 100%;
  height: 1px;
}
.dv-tabs-container::-webkit-scrollbar {
  height: 3px;
}
.dv-tabs-container {
  /* Track */
}
.dv-tabs-container::-webkit-scrollbar-track {
  background: transparent;
}
.dv-tabs-container {
  /* Handle */
}
.dv-tabs-container::-webkit-scrollbar-thumb {
  background: var(--dv-tabs-container-scrollbar-color);
}

.dv-scrollable > .dv-tabs-container {
  overflow: hidden;
}

.dv-tab {
  user-select: none;
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  outline: none;
  padding: 0.25rem 0.5rem;
  cursor: pointer;
  position: relative;
  box-sizing: border-box;
  font-size: var(--dv-tab-font-size);
  margin: var(--dv-tab-margin);
  touch-action: none;
}
.dv-tab.dv-tab--shifting {
  will-change: transform, margin-left, margin-right, margin-top, margin-bottom;
  transition: transform var(--dv-transition-duration, 200ms) ease-out, margin-left var(--dv-transition-duration, 200ms) ease-out, margin-right var(--dv-transition-duration, 200ms) ease-out, margin-top var(--dv-transition-duration, 200ms) ease-out, margin-bottom var(--dv-transition-duration, 200ms) ease-out;
}
.dv-tab.dv-tab--dragging {
  width: 0 !important;
  min-width: 0 !important;
  padding: 0 !important;
  margin: 0 !important;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
  transition: width var(--dv-transition-duration, 200ms) ease-out, padding var(--dv-transition-duration, 200ms) ease-out, margin var(--dv-transition-duration, 200ms) ease-out, opacity var(--dv-transition-duration, 200ms) ease-out;
}
.dv-tab.dv-tab--group-collapsed {
  width: 0 !important;
  min-width: 0 !important;
  padding: 0 !important;
  margin: 0 !important;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
  transition: width var(--dv-transition-duration, 200ms) ease-out, padding var(--dv-transition-duration, 200ms) ease-out, margin var(--dv-transition-duration, 200ms) ease-out, opacity var(--dv-transition-duration, 200ms) ease-out;
}
.dv-tab.dv-tab--group-expanding {
  transition: width var(--dv-transition-duration, 200ms) ease-out, padding var(--dv-transition-duration, 200ms) ease-out, margin var(--dv-transition-duration, 200ms) ease-out, opacity var(--dv-transition-duration, 200ms) ease-out;
}

.dv-tab.dv-tab--pinned:has(.dv-tab-pin) {
  display: flex;
  align-items: center;
}
.dv-tab.dv-tab--pinned .dv-tab-pin {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  margin-inline-end: 4px;
  opacity: 0.7;
  pointer-events: none;
}
.dv-tab.dv-tab--pinned .dv-tab-pin .dv-svg {
  width: 11px;
  height: 11px;
}
.dv-tab.dv-tab--pinned .dv-default-tab {
  min-width: 0;
}
.dv-tab.dv-tab--pinned .dv-default-tab-action {
  display: none;
}

.dv-tab.dv-tab--pinned-compact .dv-default-tab-content {
  display: none;
}
.dv-tab.dv-tab--pinned-compact .dv-tab-pin {
  margin-inline-end: 0;
}

.dv-tabs-container:not(.dv-tabs-container--wrap):not(.dv-tabs-container-vertical) > .dv-tab.dv-tab--pinned-sticky {
  position: sticky;
  left: var(--dv-pinned-sticky-left, 0);
  z-index: 2;
}

.dv-tabs-and-actions-container.dv-tabs-and-actions-container--pinned-row {
  flex-wrap: wrap;
  height: auto;
  min-height: var(--dv-tabs-and-actions-container-height);
  align-content: flex-start;
}
.dv-tabs-and-actions-container.dv-tabs-and-actions-container--pinned-row .dv-pinned-row {
  flex: 0 0 100%;
  order: -1;
}
.dv-tabs-and-actions-container.dv-tabs-and-actions-container--pinned-row .dv-tab.dv-tab--pinned {
  display: none;
}

.dv-pinned-row {
  display: flex;
  align-items: center;
  gap: 2px;
  box-sizing: border-box;
  width: 100%;
  min-height: var(--dv-tabs-and-actions-container-height);
  padding: 2px 4px;
  background-color: var(--dv-tabs-and-actions-container-background-color);
  border-bottom: 1px solid var(--dv-tab-divider-color);
}

.dv-pinned-tab {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  box-sizing: border-box;
  padding: 0.25rem 0.5rem;
  font-size: var(--dv-tab-font-size);
  cursor: pointer;
  user-select: none;
  background-color: var(--dv-activegroup-hiddenpanel-tab-background-color);
  color: var(--dv-activegroup-hiddenpanel-tab-color);
}
.dv-pinned-tab.dv-pinned-tab--active {
  background-color: var(--dv-activegroup-visiblepanel-tab-background-color);
  color: var(--dv-activegroup-visiblepanel-tab-color);
}
.dv-pinned-tab .dv-pinned-tab-label {
  max-width: 120px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.dv-pinned-tab .dv-pinned-tab-unpin {
  flex-shrink: 0;
  opacity: 0.6;
}
.dv-pinned-tab .dv-pinned-tab-unpin:hover {
  opacity: 1;
}
.dv-pinned-tab.dv-pinned-tab--dragging {
  opacity: 0.5;
}
.dv-pinned-tab.dv-pinned-tab--drop-before, .dv-pinned-tab.dv-pinned-tab--drop-after {
  position: relative;
}
.dv-pinned-tab.dv-pinned-tab--drop-before::after, .dv-pinned-tab.dv-pinned-tab--drop-after::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  z-index: 10;
  pointer-events: none;
  background-color: var(--dv-drag-over-border-color);
}
.dv-pinned-tab.dv-pinned-tab--drop-before::after {
  left: 0;
}
.dv-pinned-tab.dv-pinned-tab--drop-after::after {
  right: 0;
}

@media (prefers-reduced-motion: reduce) {
  .dv-tab {
    transition: none !important;
  }
  .dv-tab-group-chip {
    transition: none !important;
  }
}
.dv-tab-group-chip {
  display: inline-flex;
  align-items: center;
  align-self: center;
  padding: var(--dv-tab-group-chip-padding);
  margin: 0 8px 0 8px;
  border-radius: var(--dv-tab-group-chip-border-radius);
  font-size: var(--dv-tab-group-chip-font-size);
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  box-sizing: border-box;
  line-height: 1;
  touch-action: none;
  background-color: var(--dv-tab-group-color);
  color: white;
}
.dv-tab-group-chip.dv-tab-group-chip--accent-off {
  background-color: transparent;
  color: inherit;
}
.dv-tab-group-chip.dv-tab-group-chip--shifting {
  will-change: margin-left, margin-top;
  transition: margin-left var(--dv-transition-duration, 200ms) ease-out, margin-top var(--dv-transition-duration, 200ms) ease-out;
}
.dv-tab-group-chip.dv-tab-group-chip--dragging {
  width: 0 !important;
  min-width: 0 !important;
  padding: 0 !important;
  margin: 0 !important;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
  transition: width var(--dv-transition-duration, 200ms) ease-out, padding var(--dv-transition-duration, 200ms) ease-out, margin var(--dv-transition-duration, 200ms) ease-out, opacity var(--dv-transition-duration, 200ms) ease-out;
}
.dv-tab-group-chip .dv-tab-group-chip-label--empty {
  display: none;
}
.dv-tab-group-chip:has(.dv-tab-group-chip-label--empty) {
  position: relative;
  width: 12px;
  height: 12px;
  padding: 0;
  border-radius: 50%;
}
.dv-tab-group-chip:has(.dv-tab-group-chip-label--empty)::before {
  content: "";
  position: absolute;
  inset: -8px;
}

.dv-tab-group-underline {
  position: absolute;
  bottom: 0;
  opacity: var(--dv-tab-group-line-opacity);
  pointer-events: none;
  z-index: 10;
}

.dv-tab-group-chip-continuation {
  position: absolute;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  opacity: var(--dv-tab-group-line-opacity);
  pointer-events: none;
  z-index: 10;
}

.dv-groupview-header-bottom .dv-tab-group-underline {
  bottom: auto;
  top: 0;
}

.dv-tabs-container-vertical .dv-tab-group-underline {
  bottom: auto;
  left: 0;
}

.dv-tabs-container-vertical .dv-tab-group-chip {
  margin: 8px 0 8px 0;
}
.dv-tabs-container-vertical .dv-tab-group-chip.dv-tab-group-chip--dragging {
  height: 0 !important;
  min-height: 0 !important;
  width: auto !important;
  min-width: initial !important;
  transition: height var(--dv-transition-duration, 200ms) ease-out, padding var(--dv-transition-duration, 200ms) ease-out, margin var(--dv-transition-duration, 200ms) ease-out, opacity var(--dv-transition-duration, 200ms) ease-out;
}
.dv-tabs-container-vertical .dv-tab {
  padding: 0.5rem 0.25rem;
}
.dv-tabs-container-vertical .dv-tab.dv-tab--group-collapsed {
  height: 0 !important;
  min-height: 0 !important;
  width: auto !important;
  min-width: initial !important;
  transition: height var(--dv-transition-duration, 200ms) ease-out, padding var(--dv-transition-duration, 200ms) ease-out, margin var(--dv-transition-duration, 200ms) ease-out, opacity var(--dv-transition-duration, 200ms) ease-out;
}
.dv-tabs-container-vertical .dv-tab.dv-tab--group-expanding {
  transition: height var(--dv-transition-duration, 200ms) ease-out, padding var(--dv-transition-duration, 200ms) ease-out, margin var(--dv-transition-duration, 200ms) ease-out, opacity var(--dv-transition-duration, 200ms) ease-out;
}
.dv-tabs-container-vertical .dv-tab.dv-tab--dragging {
  height: 0 !important;
  min-height: 0 !important;
  width: auto !important;
  min-width: initial !important;
  transition: height var(--dv-transition-duration, 200ms) ease-out, padding var(--dv-transition-duration, 200ms) ease-out, margin var(--dv-transition-duration, 200ms) ease-out, opacity var(--dv-transition-duration, 200ms) ease-out;
}

.dv-tabs-overflow-container {
  flex-direction: column;
  height: unset;
  font-size: var(--dv-tabs-and-actions-container-font-size);
  max-height: min(50vh, 400px);
  overflow-y: auto;
  border: 1px solid var(--dv-tab-divider-color);
  background-color: var(--dv-group-view-background-color);
  /* Scrollbar styling for webkit browsers */
}
.dv-tabs-overflow-container::-webkit-scrollbar {
  width: 6px;
}
.dv-tabs-overflow-container::-webkit-scrollbar-track {
  background: transparent;
}
.dv-tabs-overflow-container::-webkit-scrollbar-thumb {
  background: var(--dv-tabs-container-scrollbar-color);
  border-radius: 3px;
}
.dv-tabs-overflow-container {
  /* Firefox scrollbar */
  scrollbar-width: thin;
}
.dv-tabs-overflow-container .dv-tab:not(:last-child) {
  border-bottom: 1px solid var(--dv-tab-divider-color);
}
.dv-tabs-overflow-container .dv-active-tab {
  background-color: var(--dv-activegroup-visiblepanel-tab-background-color);
  color: var(--dv-activegroup-visiblepanel-tab-color);
}
.dv-tabs-overflow-container .dv-inactive-tab {
  background-color: var(--dv-activegroup-hiddenpanel-tab-background-color);
  color: var(--dv-activegroup-hiddenpanel-tab-color);
}
.dv-tabs-overflow-container .dv-tabs-overflow-group-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  font-size: 0.8em;
  font-weight: 600;
  color: var(--dv-activegroup-hiddenpanel-tab-color);
  cursor: pointer;
  border-bottom: 1px solid var(--dv-tab-divider-color);
}
.dv-tabs-overflow-container .dv-tabs-overflow-group-header:hover {
  background-color: var(--dv-icon-hover-background-color);
}
.dv-tabs-overflow-container .dv-tabs-overflow-group-color {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
  background-color: var(--dv-tab-group-color);
}
.dv-tabs-overflow-container .dv-tabs-overflow-group-label {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dv-tabs-overflow-container .dv-tabs-overflow-group-collapsed-badge {
  font-size: 0.75em;
  font-weight: 400;
  opacity: 0.7;
  padding: 1px 4px;
  border-radius: 3px;
  background-color: var(--dv-tab-divider-color);
}
.dv-tabs-overflow-container .dv-tabs-overflow-pinned-header {
  cursor: default;
}
.dv-tabs-overflow-container .dv-tabs-overflow-pinned-header:hover {
  background-color: transparent;
}
.dv-tabs-overflow-container .dv-tabs-overflow-pinned-header .dv-tabs-overflow-pinned-icon {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  opacity: 0.7;
}
.dv-tabs-overflow-container .dv-tabs-overflow-pinned-header .dv-tabs-overflow-pinned-icon .dv-svg {
  width: 11px;
  height: 11px;
}
.dv-tabs-overflow-container .dv-tab.dv-tab--grouped {
  padding-left: 16px;
}

/*
 * Advanced overflow popover (AdvancedOverflowModule): the same container as the
 * free list, upgraded in place with a search input, a scrollable listbox, and a
 * keyboard-highlighted active row. Styles live in core so the module ships no
 * CSS; they are inert unless the module renders this body.
 */
.dv-tabs-overflow-container.dv-tabs-overflow-advanced {
  min-width: 220px;
}
.dv-tabs-overflow-container.dv-tabs-overflow-advanced .dv-tabs-overflow-search {
  box-sizing: border-box;
  width: 100%;
  padding: 6px 8px;
  border: none;
  border-bottom: 1px solid var(--dv-tab-divider-color);
  outline: none;
  font-size: inherit;
  font-family: inherit;
  color: var(--dv-activegroup-visiblepanel-tab-color);
  background-color: var(--dv-group-view-background-color);
}
.dv-tabs-overflow-container.dv-tabs-overflow-advanced .dv-tabs-overflow-list {
  display: flex;
  flex-direction: column;
  outline: none;
}
.dv-tabs-overflow-container.dv-tabs-overflow-advanced .dv-tab.dv-tabs-overflow-option--focused {
  outline: 1px solid var(--dv-tab-divider-color);
  outline-offset: -1px;
  background-color: var(--dv-icon-hover-background-color);
}
.dv-tabs-and-actions-container {
  display: flex;
  background-color: var(--dv-tabs-and-actions-container-background-color);
  flex-shrink: 0;
  box-sizing: border-box;
  height: var(--dv-tabs-and-actions-container-height);
  font-size: var(--dv-tabs-and-actions-container-font-size);
  /**
   * Multi-row (wrapping) tabs: when the tab list wraps onto multiple rows
   * (\`.dv-tabs-container--wrap\`, toggled by the \`MultiRowTabsModule\`), the
   * header grows to fit instead of clipping. Inert otherwise: the single-row
   * fixed height above is unchanged.
   */
}
.dv-tabs-and-actions-container:has(.dv-tabs-container--wrap) {
  height: auto;
  min-height: var(--dv-tabs-and-actions-container-height);
  align-items: flex-start;
}
.dv-tabs-and-actions-container:has(.dv-tabs-container--wrap) > .dv-pre-actions-container,
.dv-tabs-and-actions-container:has(.dv-tabs-container--wrap) > .dv-left-actions-container,
.dv-tabs-and-actions-container:has(.dv-tabs-container--wrap) > .dv-right-actions-container,
.dv-tabs-and-actions-container:has(.dv-tabs-container--wrap) > .dv-void-container {
  height: var(--dv-tabs-and-actions-container-height);
}
.dv-tabs-and-actions-container.dv-single-tab.dv-full-width-single-tab .dv-scrollable {
  flex-grow: 1;
}
.dv-tabs-and-actions-container.dv-single-tab.dv-full-width-single-tab .dv-tabs-container {
  flex-grow: 1;
}
.dv-tabs-and-actions-container.dv-single-tab.dv-full-width-single-tab .dv-tabs-container .dv-tab {
  flex-grow: 1;
  padding: 0px;
}
.dv-tabs-and-actions-container.dv-single-tab.dv-full-width-single-tab .dv-void-container {
  flex-grow: 0;
}
.dv-tabs-and-actions-container .dv-void-container {
  display: flex;
  flex-grow: 1;
  user-select: none;
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  touch-action: none;
}
.dv-tabs-and-actions-container .dv-void-container.dv-draggable {
  cursor: grab;
}
.dv-tabs-and-actions-container .dv-right-actions-container {
  display: flex;
}
.dv-tabs-and-actions-container .dv-right-actions-container.dv-right-actions-container-vertical {
  flex-direction: column;
}
.dv-tabs-and-actions-container.dv-groupview-header-vertical {
  flex-direction: column;
  height: auto;
  width: var(--dv-tabs-and-actions-container-height);
}
.dv-tabs-and-actions-container.dv-groupview-header-vertical:has(.dv-tabs-container--wrap) {
  width: auto;
  min-width: var(--dv-tabs-and-actions-container-height);
}
.dv-tabs-and-actions-container.dv-groupview-header-vertical:has(.dv-tabs-container--wrap) > .dv-scrollable {
  align-self: stretch;
}
.dv-watermark {
  display: flex;
  height: 100%;
}
.dv-dockview {
  position: relative;
  background-color: var(--dv-group-view-background-color);
}
.dv-dockview .dv-watermark-container {
  position: absolute;
  top: 0px;
  left: 0px;
  height: 100%;
  width: 100%;
  z-index: 1;
}
.dv-dockview .dv-overlay-render-container {
  position: relative;
}

.dv-groupview.dv-active-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab {
  background-color: var(--dv-activegroup-visiblepanel-tab-background-color);
  color: var(--dv-activegroup-visiblepanel-tab-color);
}
.dv-groupview.dv-active-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-inactive-tab {
  background-color: var(--dv-activegroup-hiddenpanel-tab-background-color);
  color: var(--dv-activegroup-hiddenpanel-tab-color);
}
.dv-groupview.dv-inactive-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab {
  background-color: var(--dv-inactivegroup-visiblepanel-tab-background-color);
  color: var(--dv-inactivegroup-visiblepanel-tab-color);
}
.dv-groupview.dv-inactive-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-inactive-tab {
  background-color: var(--dv-inactivegroup-hiddenpanel-tab-background-color);
  color: var(--dv-inactivegroup-hiddenpanel-tab-color);
}

/**
 * when a tab is dragged we lose the above stylings because they are conditional on parent elements
 * therefore we also set some stylings for the dragging event
 **/
.dv-tab.dv-tab-dragging {
  background-color: var(--dv-activegroup-visiblepanel-tab-background-color);
  color: var(--dv-activegroup-visiblepanel-tab-color);
}

.dv-keyboard-docking-hint {
  position: absolute;
  left: 50%;
  bottom: 8px;
  transform: translateX(-50%);
  z-index: 100;
  max-width: 90%;
  padding: 4px 10px;
  border-radius: 4px;
  font-size: 12px;
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
  background-color: var(--dv-context-menu-background-color, var(--dv-group-view-background-color));
  color: var(--dv-activegroup-visiblepanel-tab-color);
  border: 1px solid var(--dv-tab-divider-color);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
}
.dv-groupview {
  display: flex;
  height: 100%;
  background-color: var(--dv-group-view-background-color);
  overflow: hidden;
  flex-direction: column;
}
.dv-groupview:focus {
  outline: none;
}
.dv-groupview > .dv-content-container {
  flex-grow: 1;
  min-height: 0;
  outline: none;
}
.dv-groupview.dv-groupview-header-bottom {
  flex-direction: column-reverse;
}
.dv-groupview.dv-groupview-header-left {
  flex-direction: row;
}
.dv-groupview.dv-groupview-header-right {
  flex-direction: row-reverse;
}
.dv-groupview.dv-groupview-edge.dv-edge-collapsed > .dv-content-container {
  display: none;
}
.dv-root-wrapper {
  height: 100%;
  width: 100%;
}
.dv-grid-view,
.dv-branch-node {
  height: 100%;
  width: 100%;
}
.dv-debug .dv-resize-container .dv-resize-handle-top {
  background-color: red;
}
.dv-debug .dv-resize-container .dv-resize-handle-bottom {
  background-color: green;
}
.dv-debug .dv-resize-container .dv-resize-handle-left {
  background-color: yellow;
}
.dv-debug .dv-resize-container .dv-resize-handle-right {
  background-color: blue;
}
.dv-debug .dv-resize-container .dv-resize-handle-topleft,
.dv-debug .dv-resize-container .dv-resize-handle-topright,
.dv-debug .dv-resize-container .dv-resize-handle-bottomleft,
.dv-debug .dv-resize-container .dv-resize-handle-bottomright {
  background-color: cyan;
}

.dv-floating-overlay-host {
  position: absolute;
  pointer-events: none;
}
.dv-floating-overlay-host > .dv-resize-container {
  pointer-events: auto;
}

.dv-edge-peek {
  background-color: var(--dv-group-view-background-color);
  border: 1px solid var(--dv-separator-border);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.4);
}
.dv-edge-peek > * {
  width: 100%;
  height: 100%;
  overflow: auto;
}

.dv-auto-edge-band {
  position: absolute;
  pointer-events: none;
  z-index: var(--dv-overlay-z-index, 999);
  background-color: var(--dv-edge-dock-indicator-color);
  box-shadow: 0 0 6px var(--dv-edge-dock-indicator-color);
}

.dv-edge-drop-strip {
  position: absolute;
  z-index: var(--dv-overlay-z-index, 999);
}
.dv-edge-drop-strip--top, .dv-edge-drop-strip--bottom {
  height: var(--dv-edge-drop-strip-size, 8px);
}
.dv-edge-drop-strip--left, .dv-edge-drop-strip--right {
  width: var(--dv-edge-drop-strip-size, 8px);
}
.dv-edge-drop-strip--bottom {
  transform: translateY(-100%);
}
.dv-edge-drop-strip--right {
  transform: translateX(-100%);
}

.dv-edge-peek-header {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 4px 0 8px;
  box-sizing: border-box;
  background-color: var(--dv-group-view-background-color);
  border: 1px solid var(--dv-separator-border);
  border-bottom: none;
  color: var(--dv-activegroup-visiblepanel-tab-color);
  font-size: 12px;
}
.dv-edge-peek-header .dv-edge-peek-pin,
.dv-edge-peek-header .dv-edge-peek-close {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  cursor: pointer;
  border: none;
  padding: 4px;
  color: inherit;
  background: transparent;
  outline: none;
}
.dv-edge-peek-header .dv-edge-peek-pin:hover,
.dv-edge-peek-header .dv-edge-peek-close:hover {
  border-radius: 2px;
  background-color: var(--dv-icon-hover-background-color);
}
.dv-edge-peek-header .dv-edge-peek-pin:focus-visible,
.dv-edge-peek-header .dv-edge-peek-close:focus-visible {
  border-radius: 2px;
  outline: 1px solid var(--dv-tab-divider-color);
  outline-offset: -1px;
}

.dv-edge-peek-title {
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dv-resize-container > .dv-grid-view {
  width: 100%;
  height: 100%;
}

.dv-resize-container-with-titlebar {
  display: flex;
  flex-direction: column;
}
.dv-resize-container-with-titlebar > .dv-floating-titlebar {
  flex: 0 0 auto;
}
.dv-resize-container-with-titlebar > .dv-grid-view {
  height: auto;
  flex: 1 1 0;
  min-height: 0;
}

.dv-floating-titlebar {
  box-sizing: border-box;
  flex-shrink: 0;
  height: var(--dv-floating-titlebar-height, 22px);
  background-color: var(--dv-floating-titlebar-background-color);
  border-bottom: var(--dv-floating-titlebar-border-bottom, none);
  user-select: none;
  touch-action: none;
}
.dv-floating-titlebar.dv-draggable {
  cursor: grab;
}

.dv-resize-container {
  --dv-overlay-z-index: var(--dv-overlay-z-index, 999);
  position: absolute;
  z-index: calc(var(--dv-overlay-z-index) - 2);
  background-color: var(--dv-group-view-background-color);
  border: var(--dv-floating-border);
  box-shadow: var(--dv-floating-box-shadow);
  /* GPU optimizations for floating group movement */
  will-change: transform, opacity;
  transform: translate3d(0, 0, 0);
  backface-visibility: hidden;
}
.dv-resize-container.dv-hidden {
  display: none;
}
.dv-resize-container.dv-resize-container-dragging {
  opacity: var(--dv-floating-group-dragging-opacity);
  /* Enhanced GPU acceleration during drag */
  will-change: transform, opacity;
}
.dv-resize-container .dv-resize-handle-top,
.dv-resize-container .dv-resize-handle-bottom,
.dv-resize-container .dv-resize-handle-left,
.dv-resize-container .dv-resize-handle-right,
.dv-resize-container .dv-resize-handle-topleft,
.dv-resize-container .dv-resize-handle-topright,
.dv-resize-container .dv-resize-handle-bottomleft,
.dv-resize-container .dv-resize-handle-bottomright {
  touch-action: none;
}
.dv-resize-container .dv-resize-handle-top {
  height: 4px;
  width: calc(100% - 8px);
  left: 4px;
  top: -2px;
  z-index: var(--dv-overlay-z-index);
  position: absolute;
  cursor: ns-resize;
}
.dv-resize-container .dv-resize-handle-bottom {
  height: 4px;
  width: calc(100% - 8px);
  left: 4px;
  bottom: -2px;
  z-index: var(--dv-overlay-z-index);
  position: absolute;
  cursor: ns-resize;
}
.dv-resize-container .dv-resize-handle-left {
  height: calc(100% - 8px);
  width: 4px;
  left: -2px;
  top: 4px;
  z-index: var(--dv-overlay-z-index);
  position: absolute;
  cursor: ew-resize;
}
.dv-resize-container .dv-resize-handle-right {
  height: calc(100% - 8px);
  width: 4px;
  right: -2px;
  top: 4px;
  z-index: var(--dv-overlay-z-index);
  position: absolute;
  cursor: ew-resize;
}
.dv-resize-container .dv-resize-handle-topleft {
  height: 4px;
  width: 4px;
  top: -2px;
  left: -2px;
  z-index: var(--dv-overlay-z-index);
  position: absolute;
  cursor: nw-resize;
}
.dv-resize-container .dv-resize-handle-topright {
  height: 4px;
  width: 4px;
  right: -2px;
  top: -2px;
  z-index: var(--dv-overlay-z-index);
  position: absolute;
  cursor: ne-resize;
}
.dv-resize-container .dv-resize-handle-bottomleft {
  height: 4px;
  width: 4px;
  left: -2px;
  bottom: -2px;
  z-index: var(--dv-overlay-z-index);
  position: absolute;
  cursor: sw-resize;
}
.dv-resize-container .dv-resize-handle-bottomright {
  height: 4px;
  width: 4px;
  right: -2px;
  bottom: -2px;
  z-index: var(--dv-overlay-z-index);
  position: absolute;
  cursor: se-resize;
}
@media (pointer: coarse) {
  .dv-resize-container .dv-resize-handle-top,
  .dv-resize-container .dv-resize-handle-bottom {
    height: 16px;
    width: calc(100% - 48px);
    left: 24px;
  }
  .dv-resize-container .dv-resize-handle-top {
    top: -10px;
  }
  .dv-resize-container .dv-resize-handle-bottom {
    bottom: -10px;
  }
  .dv-resize-container .dv-resize-handle-left,
  .dv-resize-container .dv-resize-handle-right {
    width: 16px;
    height: calc(100% - 48px);
    top: 24px;
  }
  .dv-resize-container .dv-resize-handle-left {
    left: -10px;
  }
  .dv-resize-container .dv-resize-handle-right {
    right: -10px;
  }
  .dv-resize-container .dv-resize-handle-topleft,
  .dv-resize-container .dv-resize-handle-topright,
  .dv-resize-container .dv-resize-handle-bottomleft,
  .dv-resize-container .dv-resize-handle-bottomright {
    height: 24px;
    width: 24px;
  }
  .dv-resize-container .dv-resize-handle-topleft {
    top: -12px;
    left: -12px;
  }
  .dv-resize-container .dv-resize-handle-topright {
    top: -12px;
    right: -12px;
  }
  .dv-resize-container .dv-resize-handle-bottomleft {
    bottom: -12px;
    left: -12px;
  }
  .dv-resize-container .dv-resize-handle-bottomright {
    bottom: -12px;
    right: -12px;
  }
}

.dv-smart-guides {
  pointer-events: none;
  z-index: calc(var(--dv-overlay-z-index, 999) + 100);
}

.dv-smart-guide {
  background-color: var(--dv-smart-guides-color, #1f9cf0);
}

.dv-smart-guide-preview {
  box-sizing: border-box;
  background-color: var(--dv-smart-guides-preview-color, rgba(31, 156, 240, 0.18));
  border: 1px solid var(--dv-smart-guides-color, #1f9cf0);
}
.dv-render-overlay {
  --dv-overlay-z-index: var(--dv-overlay-z-index, 999);
  position: absolute;
  z-index: 1;
  width: 100%;
  height: 100%;
  contain: layout paint;
  isolation: isolate;
  /* GPU optimizations */
  will-change: transform;
  transform: translate3d(0, 0, 0);
  backface-visibility: hidden;
}
.dv-render-overlay.dv-render-overlay-float {
  z-index: calc(var(--dv-overlay-z-index) - 1);
}

.dv-debug .dv-render-overlay {
  outline: 1px solid red;
  outline-offset: -1;
}
.dv-pane-container {
  height: 100%;
  width: 100%;
}
.dv-pane-container.dv-animated .dv-view {
  /* GPU optimizations for smooth pane animations */
  will-change: transform;
  transform: translate3d(0, 0, 0);
  backface-visibility: hidden;
  transition: transform 0.15s ease-out;
}
.dv-pane-container .dv-view {
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: 0px !important;
}
.dv-pane-container .dv-view:not(:first-child)::before {
  background-color: transparent !important;
}
.dv-pane-container .dv-view:not(:first-child) .dv-pane > .dv-pane-header {
  border-top: 1px solid var(--dv-paneview-header-border-color, var(--dv-separator-border));
}
.dv-pane-container .dv-view .dv-default-header {
  background-color: var(--dv-group-view-background-color);
  color: var(--dv-activegroup-visiblepanel-tab-color);
  display: flex;
  padding: 0px 8px;
  cursor: pointer;
}
.dv-pane-container .dv-view .dv-default-header .dv-pane-header-icon {
  display: flex;
  justify-content: center;
  align-items: center;
}
.dv-pane-container .dv-view .dv-default-header > span {
  padding-left: 8px;
  flex-grow: 1;
}
.dv-pane-container:first-of-type > .dv-pane > .dv-pane-header {
  border-top: none !important;
}
.dv-pane-container .dv-pane {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  height: 100%;
}
.dv-pane-container .dv-pane .dv-pane-header {
  box-sizing: border-box;
  user-select: none;
  position: relative;
  outline: none;
}
.dv-pane-container .dv-pane .dv-pane-header.dv-pane-draggable {
  cursor: pointer;
}
.dv-pane-container .dv-pane .dv-pane-header:focus-visible:before, .dv-pane-container .dv-pane .dv-pane-header:has(:focus-visible):before {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  z-index: 5;
  content: "";
  pointer-events: none;
  outline: 1px solid;
  outline-width: -1px;
  outline-style: solid;
  outline-offset: -1px;
  outline-color: var(--dv-paneview-active-outline-color);
}
.dv-pane-container .dv-pane .dv-pane-body {
  overflow-y: auto;
  overflow-x: hidden;
  flex-grow: 1;
  position: relative;
  outline: none;
}
.dv-pane-container .dv-pane .dv-pane-body:focus-visible:before, .dv-pane-container .dv-pane .dv-pane-body:has(:focus-visible):before {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  z-index: 5;
  content: "";
  pointer-events: none;
  outline: 1px solid;
  outline-width: -1px;
  outline-style: solid;
  outline-offset: -1px;
  outline-color: var(--dv-paneview-active-outline-color);
}
.dv-scrollable {
  position: relative;
  overflow: hidden;
}
.dv-scrollable .dv-scrollbar {
  position: absolute;
  border-radius: 2px;
  background-color: transparent;
  /* GPU optimizations */
  will-change: background-color, transform;
  transform: translate3d(0, 0, 0);
  backface-visibility: hidden;
  transition-property: background-color;
  transition-timing-function: ease-in-out;
  transition-duration: 1s;
  transition-delay: 0s;
}
.dv-scrollable .dv-scrollbar-horizontal {
  bottom: 0px;
  left: 0px;
  height: 4px;
}
.dv-scrollable .dv-scrollbar-vertical {
  right: 0px;
  top: 0px;
  width: 4px;
}
.dv-scrollable:hover .dv-scrollbar, .dv-scrollable.dv-scrollable-resizing .dv-scrollbar, .dv-scrollable.dv-scrollable-scrolling .dv-scrollbar {
  background-color: var(--dv-scrollbar-background-color, rgba(255, 255, 255, 0.25));
}
.dv-debug .dv-split-view-container .dv-sash-container .dv-sash.dv-enabled {
  background-color: black;
}
.dv-debug .dv-split-view-container .dv-sash-container .dv-sash.dv-disabled {
  background-color: orange;
}
.dv-debug .dv-split-view-container .dv-sash-container .dv-sash.dv-maximum {
  background-color: green;
}
.dv-debug .dv-split-view-container .dv-sash-container .dv-sash.dv-minimum {
  background-color: red;
}

.dv-split-view-container {
  position: relative;
  overflow: hidden;
  height: 100%;
  width: 100%;
}
.dv-split-view-container.dv-splitview-disabled > .dv-sash-container > .dv-sash {
  pointer-events: none;
}
.dv-split-view-container.dv-animation .dv-view,
.dv-split-view-container.dv-animation .dv-sash {
  /* GPU optimizations for smooth animations */
  will-change: transform;
  transform: translate3d(0, 0, 0);
  backface-visibility: hidden;
  transition: transform 0.15s ease-out;
}
.dv-split-view-container.dv-horizontal {
  height: 100%;
}
.dv-split-view-container.dv-horizontal > .dv-sash-container > .dv-sash {
  height: 100%;
  width: 4px;
}
.dv-split-view-container.dv-horizontal > .dv-sash-container > .dv-sash.dv-enabled {
  cursor: ew-resize;
}
.dv-split-view-container.dv-horizontal > .dv-sash-container > .dv-sash.dv-disabled {
  cursor: default;
}
.dv-split-view-container.dv-horizontal > .dv-sash-container > .dv-sash.dv-maximum {
  cursor: w-resize;
}
.dv-split-view-container.dv-horizontal > .dv-sash-container > .dv-sash.dv-minimum {
  cursor: e-resize;
}
.dv-split-view-container.dv-horizontal > .dv-view-container > .dv-view:not(:first-child)::before {
  height: 100%;
  width: 1px;
}
.dv-split-view-container.dv-vertical {
  width: 100%;
}
.dv-split-view-container.dv-vertical > .dv-sash-container > .dv-sash {
  width: 100%;
  height: 4px;
}
.dv-split-view-container.dv-vertical > .dv-sash-container > .dv-sash.dv-enabled {
  cursor: ns-resize;
}
.dv-split-view-container.dv-vertical > .dv-sash-container > .dv-sash.dv-disabled {
  cursor: default;
}
.dv-split-view-container.dv-vertical > .dv-sash-container > .dv-sash.dv-maximum {
  cursor: n-resize;
}
.dv-split-view-container.dv-vertical > .dv-sash-container > .dv-sash.dv-minimum {
  cursor: s-resize;
}
.dv-split-view-container.dv-vertical > .dv-view-container > .dv-view {
  width: 100%;
}
.dv-split-view-container.dv-vertical > .dv-view-container > .dv-view:not(:first-child)::before {
  height: 1px;
  width: 100%;
}
.dv-split-view-container .dv-sash-container {
  height: 100%;
  width: 100%;
  position: absolute;
}
.dv-split-view-container .dv-sash-container .dv-sash {
  position: absolute;
  z-index: 99;
  outline: none;
  user-select: none;
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  touch-action: none;
  background-color: var(--dv-sash-color, transparent);
}
.dv-split-view-container .dv-sash-container .dv-sash:not(.disabled):active, .dv-split-view-container .dv-sash-container .dv-sash:not(.disabled):hover {
  background-color: var(--dv-active-sash-color, transparent);
  transition-property: background-color;
  transition-timing-function: ease-in-out;
  transition-duration: var(--dv-active-sash-transition-duration, 0.1s);
  transition-delay: var(--dv-active-sash-transition-delay, 0.5s);
}
@media (pointer: coarse) {
  .dv-split-view-container .dv-sash-container > .dv-sash:not(.dv-disabled)::before {
    content: "";
    position: absolute;
    background: transparent;
  }
  .dv-split-view-container.dv-horizontal > .dv-sash-container > .dv-sash:not(.dv-disabled)::before {
    top: 0;
    bottom: 0;
    left: -10px;
    right: -10px;
  }
  .dv-split-view-container.dv-vertical > .dv-sash-container > .dv-sash:not(.dv-disabled)::before {
    left: 0;
    right: 0;
    top: -10px;
    bottom: -10px;
  }
}
.dv-split-view-container .dv-view-container {
  position: relative;
  height: 100%;
  width: 100%;
}
.dv-split-view-container .dv-view-container .dv-view {
  height: 100%;
  box-sizing: border-box;
  overflow: auto;
  position: absolute;
}
.dv-split-view-container.dv-separator-border .dv-view:not(:first-child)::before {
  content: " ";
  position: absolute;
  top: 0;
  left: 0;
  z-index: 5;
  pointer-events: none;
  background-color: var(--dv-separator-border);
}
.dv-svg {
  display: inline-block;
  fill: currentcolor;
  line-height: 1;
  stroke: currentcolor;
  stroke-width: 0;
}
.dockview-theme-dark {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
}
.dockview-theme-dark .dv-drop-target-container .dv-drop-target-anchor.dv-drop-target-anchor-container-changed {
  opacity: 0;
  transition: none;
}
.dockview-theme-dark {
  color-scheme: dark;
  --dv-group-view-background-color: #1e1e1e;
  --dv-tabs-and-actions-container-background-color: #252526;
  --dv-activegroup-visiblepanel-tab-background-color: #1e1e1e;
  --dv-activegroup-hiddenpanel-tab-background-color: #2d2d2d;
  --dv-inactivegroup-visiblepanel-tab-background-color: #1e1e1e;
  --dv-inactivegroup-hiddenpanel-tab-background-color: #2d2d2d;
  --dv-tab-divider-color: #1e1e1e;
  --dv-activegroup-visiblepanel-tab-color: white;
  --dv-activegroup-hiddenpanel-tab-color: #969696;
  --dv-inactivegroup-visiblepanel-tab-color: #8f8f8f;
  --dv-inactivegroup-hiddenpanel-tab-color: #626262;
  --dv-separator-border: rgb(68, 68, 68);
  --dv-paneview-header-border-color: rgba(204, 204, 204, 0.2);
}

.dockview-theme-light {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
}
.dockview-theme-light .dv-drop-target-container .dv-drop-target-anchor.dv-drop-target-anchor-container-changed {
  opacity: 0;
  transition: none;
}
.dockview-theme-light {
  color-scheme: light;
  --dv-group-view-background-color: white;
  --dv-tabs-and-actions-container-background-color: #f3f3f3;
  --dv-activegroup-visiblepanel-tab-background-color: white;
  --dv-activegroup-hiddenpanel-tab-background-color: #ececec;
  --dv-inactivegroup-visiblepanel-tab-background-color: white;
  --dv-inactivegroup-hiddenpanel-tab-background-color: #ececec;
  --dv-tab-divider-color: white;
  --dv-activegroup-visiblepanel-tab-color: rgb(51, 51, 51);
  --dv-activegroup-hiddenpanel-tab-color: rgba(51, 51, 51, 0.7);
  --dv-inactivegroup-visiblepanel-tab-color: rgba(51, 51, 51, 0.7);
  --dv-inactivegroup-hiddenpanel-tab-color: rgba(51, 51, 51, 0.35);
  --dv-separator-border: rgba(128, 128, 128, 0.35);
  --dv-paneview-header-border-color: rgb(51, 51, 51);
  --dv-scrollbar-background-color: rgba(0, 0, 0, 0.25);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.08);
  --dv-floating-border: 1px solid rgba(0, 0, 0, 0.1);
}

.dockview-theme-vs {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
}
.dockview-theme-vs .dv-drop-target-container .dv-drop-target-anchor.dv-drop-target-anchor-container-changed {
  opacity: 0;
  transition: none;
}
.dockview-theme-vs {
  color-scheme: dark;
  --dv-group-view-background-color: #1e1e1e;
  --dv-tabs-and-actions-container-background-color: #252526;
  --dv-activegroup-visiblepanel-tab-background-color: #1e1e1e;
  --dv-activegroup-hiddenpanel-tab-background-color: #2d2d2d;
  --dv-inactivegroup-visiblepanel-tab-background-color: #1e1e1e;
  --dv-inactivegroup-hiddenpanel-tab-background-color: #2d2d2d;
  --dv-tab-divider-color: #1e1e1e;
  --dv-activegroup-visiblepanel-tab-color: white;
  --dv-activegroup-hiddenpanel-tab-color: #969696;
  --dv-inactivegroup-visiblepanel-tab-color: #8f8f8f;
  --dv-inactivegroup-hiddenpanel-tab-color: #626262;
  --dv-separator-border: rgb(68, 68, 68);
  --dv-paneview-header-border-color: rgba(204, 204, 204, 0.2);
  --dv-tabs-and-actions-container-background-color: #2d2d30;
  --dv-tabs-and-actions-container-height: 20px;
  --dv-tabs-and-actions-container-font-size: 11px;
  --dv-activegroup-visiblepanel-tab-background-color: #007acc;
  --dv-inactivegroup-visiblepanel-tab-background-color: #3f3f46;
  --dv-activegroup-visiblepanel-tab-color: white;
  --dv-activegroup-hiddenpanel-tab-color: white;
  --dv-inactivegroup-visiblepanel-tab-color: white;
  --dv-inactivegroup-hiddenpanel-tab-color: white;
}
.dockview-theme-vs .dv-groupview.dv-active-group > .dv-tabs-and-actions-container {
  box-sizing: content-box;
  border-bottom: 2px solid var(--dv-activegroup-visiblepanel-tab-background-color);
}
.dockview-theme-vs .dv-groupview.dv-active-group > .dv-tabs-and-actions-container .dv-tab.dv-active-tab {
  border-top: 2px solid var(--dv-activegroup-visiblepanel-tab-background-color);
}
.dockview-theme-vs .dv-groupview.dv-active-group > .dv-tabs-and-actions-container .dv-tab.dv-inactive-tab {
  border-top: 2px solid var(--dv-activegroup-hiddenpanel-tab-background-color);
}
.dockview-theme-vs .dv-groupview.dv-inactive-group > .dv-tabs-and-actions-container {
  box-sizing: content-box;
  border-bottom: 2px solid var(--dv-inactivegroup-visiblepanel-tab-background-color);
}
.dockview-theme-vs .dv-groupview.dv-inactive-group > .dv-tabs-and-actions-container .dv-tab.dv-active-tab {
  border-top: 2px solid var(--dv-inactivegroup-visiblepanel-tab-background-color);
}
.dockview-theme-vs .dv-groupview.dv-inactive-group > .dv-tabs-and-actions-container .dv-tab.dv-inactive-tab {
  border-top: 2px solid var(--dv-inactivegroup-hiddenpanel-tab-background-color);
}

.dockview-theme-abyss {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
}
.dockview-theme-abyss .dv-drop-target-container .dv-drop-target-anchor.dv-drop-target-anchor-container-changed {
  opacity: 0;
  transition: none;
}
.dockview-theme-abyss {
  color-scheme: dark;
  --dv-color-abyss-dark: #000c18;
  --dv-color-abyss: #10192c;
  --dv-color-abyss-light: #1c1c2a;
  --dv-color-abyss-lighter: #2b2b4a;
  --dv-color-abyss-accent: rgb(91, 30, 207);
  --dv-color-abyss-primary-text: white;
  --dv-color-abyss-secondary-text: rgb(148, 151, 169);
  --dv-group-view-background-color: var(--dv-color-abyss-dark);
  --dv-tabs-and-actions-container-background-color: var(
      --dv-color-abyss-light
  );
  --dv-activegroup-visiblepanel-tab-background-color: var(
      --dv-color-abyss-dark
  );
  --dv-activegroup-hiddenpanel-tab-background-color: var(--dv-color-abyss);
  --dv-inactivegroup-visiblepanel-tab-background-color: var(
      --dv-color-abyss-dark
  );
  --dv-inactivegroup-hiddenpanel-tab-background-color: var(--dv-color-abyss);
  --dv-tab-divider-color: var(--dv-color-abyss-lighter);
  --dv-activegroup-visiblepanel-tab-color: white;
  --dv-activegroup-hiddenpanel-tab-color: rgba(255, 255, 255, 0.5);
  --dv-inactivegroup-visiblepanel-tab-color: rgba(255, 255, 255, 0.5);
  --dv-inactivegroup-hiddenpanel-tab-color: rgba(255, 255, 255, 0.25);
  --dv-separator-border: var(--dv-color-abyss-lighter);
  --dv-paneview-header-border-color: var(--dv-color-abyss-lighter);
  --dv-paneview-active-outline-color: #596f99;
}

.dockview-theme-dracula {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
}
.dockview-theme-dracula .dv-drop-target-container .dv-drop-target-anchor.dv-drop-target-anchor-container-changed {
  opacity: 0;
  transition: none;
}
.dockview-theme-dracula {
  color-scheme: dark;
  --dv-group-view-background-color: #282a36;
  --dv-tabs-and-actions-container-background-color: #191a21;
  --dv-activegroup-visiblepanel-tab-background-color: #282a36;
  --dv-activegroup-hiddenpanel-tab-background-color: #21222c;
  --dv-inactivegroup-visiblepanel-tab-background-color: #282a36;
  --dv-inactivegroup-hiddenpanel-tab-background-color: #21222c;
  --dv-tab-divider-color: #191a21;
  --dv-activegroup-visiblepanel-tab-color: rgb(248, 248, 242);
  --dv-activegroup-hiddenpanel-tab-color: rgb(98, 114, 164);
  --dv-inactivegroup-visiblepanel-tab-color: rgba(248, 248, 242, 0.5);
  --dv-inactivegroup-hiddenpanel-tab-color: rgba(98, 114, 164, 0.5);
  --dv-separator-border: #bd93f9;
  --dv-paneview-header-border-color: #bd93f9;
  --dv-paneview-active-outline-color: #6272a4;
}
.dockview-theme-dracula .dv-groupview.dv-active-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab {
  position: relative;
}
.dockview-theme-dracula .dv-groupview.dv-active-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab::after {
  position: absolute;
  left: 0px;
  bottom: 0px;
  content: "";
  width: 100%;
  height: 1px;
  background-color: #94527e;
  z-index: 999;
}
.dockview-theme-dracula .dv-groupview.dv-inactive-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab {
  position: relative;
}
.dockview-theme-dracula .dv-groupview.dv-inactive-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab::after {
  position: absolute;
  left: 0px;
  bottom: 0px;
  content: "";
  width: 100%;
  height: 1px;
  background-color: #5e3d5a;
  z-index: 999;
}

.dockview-theme-nord {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
}
.dockview-theme-nord .dv-drop-target-container .dv-drop-target-anchor.dv-drop-target-anchor-container-changed {
  opacity: 0;
  transition: none;
}
.dockview-theme-nord {
  color-scheme: dark;
  --dv-color-nord-polar-0: #2e3440;
  --dv-color-nord-polar-1: #3b4252;
  --dv-color-nord-polar-2: #434c5e;
  --dv-color-nord-polar-3: #4c566a;
  --dv-color-nord-frost: #88c0d0;
  --dv-color-nord-frost-2: #81a1c1;
  --dv-color-nord-snow-0: #eceff4;
  --dv-color-nord-snow-1: #d8dee9;
  --dv-group-view-background-color: var(--dv-color-nord-polar-0);
  --dv-tabs-and-actions-container-background-color: var(
      --dv-color-nord-polar-1
  );
  --dv-activegroup-visiblepanel-tab-background-color: var(
      --dv-color-nord-polar-0
  );
  --dv-activegroup-hiddenpanel-tab-background-color: var(
      --dv-color-nord-polar-2
  );
  --dv-inactivegroup-visiblepanel-tab-background-color: var(
      --dv-color-nord-polar-1
  );
  --dv-inactivegroup-hiddenpanel-tab-background-color: var(
      --dv-color-nord-polar-2
  );
  --dv-activegroup-visiblepanel-tab-color: var(--dv-color-nord-snow-0);
  --dv-activegroup-hiddenpanel-tab-color: var(--dv-color-nord-snow-1);
  --dv-inactivegroup-visiblepanel-tab-color: #8a9bbf;
  --dv-inactivegroup-hiddenpanel-tab-color: #5e6f8e;
  --dv-separator-border: var(--dv-color-nord-polar-3);
  --dv-paneview-header-border-color: var(--dv-color-nord-polar-3);
  --dv-paneview-active-outline-color: var(--dv-color-nord-frost);
  --dv-active-sash-color: var(--dv-color-nord-frost);
  --dv-scrollbar-background-color: rgba(76, 86, 106, 0.5);
}
.dockview-theme-nord .dv-groupview.dv-active-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab {
  position: relative;
}
.dockview-theme-nord .dv-groupview.dv-active-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab::after {
  position: absolute;
  left: 0px;
  bottom: 0px;
  content: "";
  width: 100%;
  height: 2px;
  background-color: var(--dv-color-nord-frost);
  z-index: 999;
}
.dockview-theme-nord .dv-groupview.dv-inactive-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab {
  position: relative;
}
.dockview-theme-nord .dv-groupview.dv-inactive-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab::after {
  position: absolute;
  left: 0px;
  bottom: 0px;
  content: "";
  width: 100%;
  height: 2px;
  background-color: var(--dv-color-nord-frost-2);
  z-index: 999;
}

.dockview-theme-nord-spaced {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
  --dv-spacing-padding: 10px;
  --dv-tab-font-size: 12px;
  --dv-border-radius: 12px;
  --dv-tab-margin-block: 0.5rem;
  --dv-tab-margin-inline: 0.25rem;
  --dv-tab-margin: var(--dv-tab-margin-block) var(--dv-tab-margin-inline);
  --dv-tabs-and-actions-container-height: 44px;
  --dv-tab-border-radius: 8px;
  --dv-sash-border-radius: 4px;
  --dv-dropdown-border-radius: 8px;
  --dv-tab-close-icon-size: 8px;
  --dv-floating-group-border: 2px solid var(--dv-group-view-background-color);
  --dv-floating-titlebar-background-color: var(
      --dv-group-view-background-color
  );
  --dv-floating-titlebar-border-bottom: none;
  box-sizing: border-box;
  padding: var(--dv-spacing-padding);
  background-color: var(--dv-group-view-background-color);
}
.dockview-theme-nord-spaced .dv-dockview {
  padding: 0;
}
.dockview-theme-nord-spaced .dv-resize-container:has(> .dv-groupview) {
  border-radius: 8px;
}
.dockview-theme-nord-spaced .dv-sash {
  border-radius: var(--dv-sash-border-radius);
}
.dockview-theme-nord-spaced .dv-drop-target-anchor {
  border-radius: calc(var(--dv-border-radius) / 4);
}
.dockview-theme-nord-spaced .dv-drop-target-anchor.dv-drop-target-content {
  border-radius: var(--dv-border-radius);
}
.dockview-theme-nord-spaced .dv-resize-container {
  border-radius: var(--dv-border-radius) !important;
  border: none;
}
.dockview-theme-nord-spaced .dv-resize-container .dv-groupview {
  border: var(--dv-floating-group-border);
}
.dockview-theme-nord-spaced .dv-resize-container > .dv-grid-view {
  box-sizing: border-box;
  padding: var(--dv-spacing-padding);
}
.dockview-theme-nord-spaced .dv-resize-container-with-titlebar > .dv-grid-view {
  padding-top: 0;
}
.dockview-theme-nord-spaced .dv-resize-container-with-titlebar > .dv-floating-titlebar {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-nord-spaced .dv-tabs-overflow-container,
.dockview-theme-nord-spaced .dv-tabs-overflow-dropdown-default {
  border-radius: var(--dv-dropdown-border-radius);
  height: unset !important;
}
.dockview-theme-nord-spaced .dv-render-overlay {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-nord-spaced .dv-tab {
  border-radius: var(--dv-tab-border-radius);
}
.dockview-theme-nord-spaced .dv-tab .dv-svg {
  height: var(--dv-tab-close-icon-size);
  width: var(--dv-tab-close-icon-size);
}
.dockview-theme-nord-spaced .dv-tabs-container--wrap:not(.dv-tabs-container-vertical) .dv-tab {
  height: calc(var(--dv-tabs-and-actions-container-height) - 2 * var(--dv-tab-margin-block));
}
.dockview-theme-nord-spaced .dv-tabs-container-vertical .dv-tab {
  margin: var(--dv-tab-margin-inline) var(--dv-tab-margin-block);
}
.dockview-theme-nord-spaced .dv-tabs-container--wrap.dv-tabs-container-vertical .dv-tab {
  width: calc(var(--dv-tabs-and-actions-container-height) - 2 * var(--dv-tab-margin-block));
}
.dockview-theme-nord-spaced .dv-groupview {
  border-radius: var(--dv-border-radius);
}
.dockview-theme-nord-spaced .dv-groupview .dv-tabs-and-actions-container {
  padding: 0px calc(var(--dv-border-radius) / 2);
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-nord-spaced .dv-groupview .dv-tabs-and-actions-container.dv-groupview-header-vertical {
  padding: calc(var(--dv-border-radius) / 2) 0;
}
.dockview-theme-nord-spaced .dv-groupview .dv-content-container {
  background-color: var(--dv-tabs-and-actions-container-background-color);
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-nord-spaced .dv-groupview.dv-groupview-header-bottom > .dv-tabs-and-actions-container {
  border-radius: 0 0 var(--dv-border-radius) var(--dv-border-radius);
}
.dockview-theme-nord-spaced .dv-groupview.dv-groupview-header-bottom > .dv-content-container {
  border-radius: var(--dv-border-radius) var(--dv-border-radius) 0 0;
}
.dockview-theme-nord-spaced .dv-groupview.dv-groupview-header-left > .dv-tabs-and-actions-container {
  border-radius: var(--dv-border-radius) 0 0 var(--dv-border-radius);
}
.dockview-theme-nord-spaced .dv-groupview.dv-groupview-header-left > .dv-content-container {
  border-radius: 0 var(--dv-border-radius) var(--dv-border-radius) 0;
}
.dockview-theme-nord-spaced .dv-groupview.dv-groupview-header-right > .dv-tabs-and-actions-container {
  border-radius: 0 var(--dv-border-radius) var(--dv-border-radius) 0;
}
.dockview-theme-nord-spaced .dv-groupview.dv-groupview-header-right > .dv-content-container {
  border-radius: var(--dv-border-radius) 0 0 var(--dv-border-radius);
}
.dockview-theme-nord-spaced .dv-groupview.dv-edge-tool-window .dv-edge-peek-header {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-nord-spaced .dv-groupview.dv-edge-tool-window .dv-content-container {
  border-radius: 0;
}
.dockview-theme-nord-spaced .dv-groupview.dv-edge-tool-window .dv-tabs-and-actions-container {
  border-top-left-radius: 0;
  border-top-right-radius: 0;
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-nord-spaced .dv-edge-peek {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-nord-spaced .dv-edge-peek-clip {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-nord-spaced .dv-edge-peek-header {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-nord-spaced {
  color-scheme: dark;
  --dv-color-nord-polar-0: #2e3440;
  --dv-color-nord-polar-1: #3b4252;
  --dv-color-nord-polar-2: #434c5e;
  --dv-color-nord-polar-3: #4c566a;
  --dv-color-nord-frost: #88c0d0;
  --dv-color-nord-frost-2: #81a1c1;
  --dv-color-nord-snow-0: #eceff4;
  --dv-color-nord-snow-1: #d8dee9;
  --dv-group-view-background-color: var(--dv-color-nord-polar-0);
  --dv-tabs-and-actions-container-background-color: var(
      --dv-color-nord-polar-1
  );
  --dv-activegroup-visiblepanel-tab-background-color: var(
      --dv-color-nord-polar-2
  );
  --dv-activegroup-hiddenpanel-tab-background-color: var(
      --dv-color-nord-polar-1
  );
  --dv-inactivegroup-visiblepanel-tab-background-color: var(
      --dv-color-nord-polar-2
  );
  --dv-inactivegroup-hiddenpanel-tab-background-color: var(
      --dv-color-nord-polar-1
  );
  --dv-activegroup-visiblepanel-tab-color: var(--dv-color-nord-snow-0);
  --dv-activegroup-hiddenpanel-tab-color: var(--dv-color-nord-snow-1);
  --dv-inactivegroup-visiblepanel-tab-color: #8a9bbf;
  --dv-inactivegroup-hiddenpanel-tab-color: #5e6f8e;
  --dv-separator-border: transparent;
  --dv-paneview-header-border-color: var(--dv-color-nord-polar-3);
  --dv-paneview-active-outline-color: var(--dv-color-nord-frost);
  --dv-active-sash-color: var(--dv-color-nord-frost);
  --dv-scrollbar-background-color: rgba(76, 86, 106, 0.5);
  --dv-floating-group-border: 2px solid var(--dv-color-nord-polar-0);
}

.dockview-theme-catppuccin-mocha {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
}
.dockview-theme-catppuccin-mocha .dv-drop-target-container .dv-drop-target-anchor.dv-drop-target-anchor-container-changed {
  opacity: 0;
  transition: none;
}
.dockview-theme-catppuccin-mocha {
  color-scheme: dark;
  --dv-color-mocha-crust: #11111b;
  --dv-color-mocha-mantle: #181825;
  --dv-color-mocha-base: #1e1e2e;
  --dv-color-mocha-surface0: #313244;
  --dv-color-mocha-surface1: #45475a;
  --dv-color-mocha-text: #cdd6f4;
  --dv-color-mocha-subtext1: #bac2de;
  --dv-color-mocha-subtext0: #a6adc8;
  --dv-color-mocha-mauve: #cba6f7;
  --dv-color-mocha-lavender: #b4befe;
  --dv-group-view-background-color: var(--dv-color-mocha-base);
  --dv-tabs-and-actions-container-background-color: var(
      --dv-color-mocha-mantle
  );
  --dv-activegroup-visiblepanel-tab-background-color: var(
      --dv-color-mocha-base
  );
  --dv-activegroup-hiddenpanel-tab-background-color: var(
      --dv-color-mocha-surface0
  );
  --dv-inactivegroup-visiblepanel-tab-background-color: var(
      --dv-color-mocha-mantle
  );
  --dv-inactivegroup-hiddenpanel-tab-background-color: var(
      --dv-color-mocha-crust
  );
  --dv-activegroup-visiblepanel-tab-color: var(--dv-color-mocha-text);
  --dv-activegroup-hiddenpanel-tab-color: var(--dv-color-mocha-subtext1);
  --dv-inactivegroup-visiblepanel-tab-color: var(--dv-color-mocha-subtext0);
  --dv-inactivegroup-hiddenpanel-tab-color: rgba(166, 173, 200, 0.5);
  --dv-separator-border: var(--dv-color-mocha-surface1);
  --dv-paneview-header-border-color: var(--dv-color-mocha-surface1);
  --dv-paneview-active-outline-color: var(--dv-color-mocha-mauve);
  --dv-active-sash-color: var(--dv-color-mocha-mauve);
  --dv-scrollbar-background-color: rgba(49, 50, 68, 0.8);
}
.dockview-theme-catppuccin-mocha .dv-groupview.dv-active-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab {
  position: relative;
}
.dockview-theme-catppuccin-mocha .dv-groupview.dv-active-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab::after {
  position: absolute;
  left: 0px;
  bottom: 0px;
  content: "";
  width: 100%;
  height: 2px;
  background-color: var(--dv-color-mocha-mauve);
  z-index: 999;
}
.dockview-theme-catppuccin-mocha .dv-groupview.dv-inactive-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab {
  position: relative;
}
.dockview-theme-catppuccin-mocha .dv-groupview.dv-inactive-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab::after {
  position: absolute;
  left: 0px;
  bottom: 0px;
  content: "";
  width: 100%;
  height: 2px;
  background-color: rgba(180, 190, 254, 0.4);
  z-index: 999;
}

.dockview-theme-catppuccin-mocha-spaced {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
  --dv-spacing-padding: 10px;
  --dv-tab-font-size: 12px;
  --dv-border-radius: 12px;
  --dv-tab-margin-block: 0.5rem;
  --dv-tab-margin-inline: 0.25rem;
  --dv-tab-margin: var(--dv-tab-margin-block) var(--dv-tab-margin-inline);
  --dv-tabs-and-actions-container-height: 44px;
  --dv-tab-border-radius: 8px;
  --dv-sash-border-radius: 4px;
  --dv-dropdown-border-radius: 8px;
  --dv-tab-close-icon-size: 8px;
  --dv-floating-group-border: 2px solid var(--dv-group-view-background-color);
  --dv-floating-titlebar-background-color: var(
      --dv-group-view-background-color
  );
  --dv-floating-titlebar-border-bottom: none;
  box-sizing: border-box;
  padding: var(--dv-spacing-padding);
  background-color: var(--dv-group-view-background-color);
}
.dockview-theme-catppuccin-mocha-spaced .dv-dockview {
  padding: 0;
}
.dockview-theme-catppuccin-mocha-spaced .dv-resize-container:has(> .dv-groupview) {
  border-radius: 8px;
}
.dockview-theme-catppuccin-mocha-spaced .dv-sash {
  border-radius: var(--dv-sash-border-radius);
}
.dockview-theme-catppuccin-mocha-spaced .dv-drop-target-anchor {
  border-radius: calc(var(--dv-border-radius) / 4);
}
.dockview-theme-catppuccin-mocha-spaced .dv-drop-target-anchor.dv-drop-target-content {
  border-radius: var(--dv-border-radius);
}
.dockview-theme-catppuccin-mocha-spaced .dv-resize-container {
  border-radius: var(--dv-border-radius) !important;
  border: none;
}
.dockview-theme-catppuccin-mocha-spaced .dv-resize-container .dv-groupview {
  border: var(--dv-floating-group-border);
}
.dockview-theme-catppuccin-mocha-spaced .dv-resize-container > .dv-grid-view {
  box-sizing: border-box;
  padding: var(--dv-spacing-padding);
}
.dockview-theme-catppuccin-mocha-spaced .dv-resize-container-with-titlebar > .dv-grid-view {
  padding-top: 0;
}
.dockview-theme-catppuccin-mocha-spaced .dv-resize-container-with-titlebar > .dv-floating-titlebar {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-catppuccin-mocha-spaced .dv-tabs-overflow-container,
.dockview-theme-catppuccin-mocha-spaced .dv-tabs-overflow-dropdown-default {
  border-radius: var(--dv-dropdown-border-radius);
  height: unset !important;
}
.dockview-theme-catppuccin-mocha-spaced .dv-render-overlay {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-catppuccin-mocha-spaced .dv-tab {
  border-radius: var(--dv-tab-border-radius);
}
.dockview-theme-catppuccin-mocha-spaced .dv-tab .dv-svg {
  height: var(--dv-tab-close-icon-size);
  width: var(--dv-tab-close-icon-size);
}
.dockview-theme-catppuccin-mocha-spaced .dv-tabs-container--wrap:not(.dv-tabs-container-vertical) .dv-tab {
  height: calc(var(--dv-tabs-and-actions-container-height) - 2 * var(--dv-tab-margin-block));
}
.dockview-theme-catppuccin-mocha-spaced .dv-tabs-container-vertical .dv-tab {
  margin: var(--dv-tab-margin-inline) var(--dv-tab-margin-block);
}
.dockview-theme-catppuccin-mocha-spaced .dv-tabs-container--wrap.dv-tabs-container-vertical .dv-tab {
  width: calc(var(--dv-tabs-and-actions-container-height) - 2 * var(--dv-tab-margin-block));
}
.dockview-theme-catppuccin-mocha-spaced .dv-groupview {
  border-radius: var(--dv-border-radius);
}
.dockview-theme-catppuccin-mocha-spaced .dv-groupview .dv-tabs-and-actions-container {
  padding: 0px calc(var(--dv-border-radius) / 2);
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-catppuccin-mocha-spaced .dv-groupview .dv-tabs-and-actions-container.dv-groupview-header-vertical {
  padding: calc(var(--dv-border-radius) / 2) 0;
}
.dockview-theme-catppuccin-mocha-spaced .dv-groupview .dv-content-container {
  background-color: var(--dv-tabs-and-actions-container-background-color);
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-catppuccin-mocha-spaced .dv-groupview.dv-groupview-header-bottom > .dv-tabs-and-actions-container {
  border-radius: 0 0 var(--dv-border-radius) var(--dv-border-radius);
}
.dockview-theme-catppuccin-mocha-spaced .dv-groupview.dv-groupview-header-bottom > .dv-content-container {
  border-radius: var(--dv-border-radius) var(--dv-border-radius) 0 0;
}
.dockview-theme-catppuccin-mocha-spaced .dv-groupview.dv-groupview-header-left > .dv-tabs-and-actions-container {
  border-radius: var(--dv-border-radius) 0 0 var(--dv-border-radius);
}
.dockview-theme-catppuccin-mocha-spaced .dv-groupview.dv-groupview-header-left > .dv-content-container {
  border-radius: 0 var(--dv-border-radius) var(--dv-border-radius) 0;
}
.dockview-theme-catppuccin-mocha-spaced .dv-groupview.dv-groupview-header-right > .dv-tabs-and-actions-container {
  border-radius: 0 var(--dv-border-radius) var(--dv-border-radius) 0;
}
.dockview-theme-catppuccin-mocha-spaced .dv-groupview.dv-groupview-header-right > .dv-content-container {
  border-radius: var(--dv-border-radius) 0 0 var(--dv-border-radius);
}
.dockview-theme-catppuccin-mocha-spaced .dv-groupview.dv-edge-tool-window .dv-edge-peek-header {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-catppuccin-mocha-spaced .dv-groupview.dv-edge-tool-window .dv-content-container {
  border-radius: 0;
}
.dockview-theme-catppuccin-mocha-spaced .dv-groupview.dv-edge-tool-window .dv-tabs-and-actions-container {
  border-top-left-radius: 0;
  border-top-right-radius: 0;
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-catppuccin-mocha-spaced .dv-edge-peek {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-catppuccin-mocha-spaced .dv-edge-peek-clip {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-catppuccin-mocha-spaced .dv-edge-peek-header {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-catppuccin-mocha-spaced {
  color-scheme: dark;
  --dv-color-mocha-crust: #11111b;
  --dv-color-mocha-mantle: #181825;
  --dv-color-mocha-base: #1e1e2e;
  --dv-color-mocha-surface0: #313244;
  --dv-color-mocha-surface1: #45475a;
  --dv-color-mocha-text: #cdd6f4;
  --dv-color-mocha-subtext1: #bac2de;
  --dv-color-mocha-subtext0: #a6adc8;
  --dv-color-mocha-mauve: #cba6f7;
  --dv-color-mocha-lavender: #b4befe;
  --dv-group-view-background-color: var(--dv-color-mocha-crust);
  --dv-tabs-and-actions-container-background-color: var(
      --dv-color-mocha-mantle
  );
  --dv-activegroup-visiblepanel-tab-background-color: var(
      --dv-color-mocha-surface0
  );
  --dv-activegroup-hiddenpanel-tab-background-color: var(
      --dv-color-mocha-mantle
  );
  --dv-inactivegroup-visiblepanel-tab-background-color: var(
      --dv-color-mocha-surface0
  );
  --dv-inactivegroup-hiddenpanel-tab-background-color: var(
      --dv-color-mocha-mantle
  );
  --dv-activegroup-visiblepanel-tab-color: var(--dv-color-mocha-text);
  --dv-activegroup-hiddenpanel-tab-color: var(--dv-color-mocha-subtext1);
  --dv-inactivegroup-visiblepanel-tab-color: var(--dv-color-mocha-subtext0);
  --dv-inactivegroup-hiddenpanel-tab-color: rgba(166, 173, 200, 0.5);
  --dv-separator-border: transparent;
  --dv-paneview-header-border-color: var(--dv-color-mocha-surface1);
  --dv-paneview-active-outline-color: var(--dv-color-mocha-mauve);
  --dv-active-sash-color: var(--dv-color-mocha-mauve);
  --dv-scrollbar-background-color: rgba(49, 50, 68, 0.8);
  --dv-floating-group-border: 2px solid var(--dv-color-mocha-crust);
}

.dockview-theme-monokai {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
}
.dockview-theme-monokai .dv-drop-target-container .dv-drop-target-anchor.dv-drop-target-anchor-container-changed {
  opacity: 0;
  transition: none;
}
.dockview-theme-monokai {
  color-scheme: dark;
  --dv-color-monokai-bg: #272822;
  --dv-color-monokai-bg-light: #3e3d32;
  --dv-color-monokai-comment: #75715e;
  --dv-color-monokai-fg: #f8f8f2;
  --dv-color-monokai-green: #a6e22e;
  --dv-group-view-background-color: var(--dv-color-monokai-bg);
  --dv-tabs-and-actions-container-background-color: var(
      --dv-color-monokai-bg-light
  );
  --dv-activegroup-visiblepanel-tab-background-color: var(
      --dv-color-monokai-bg
  );
  --dv-activegroup-hiddenpanel-tab-background-color: #2d2c25;
  --dv-inactivegroup-visiblepanel-tab-background-color: var(
      --dv-color-monokai-bg
  );
  --dv-inactivegroup-hiddenpanel-tab-background-color: #2d2c25;
  --dv-activegroup-visiblepanel-tab-color: var(--dv-color-monokai-fg);
  --dv-activegroup-hiddenpanel-tab-color: var(--dv-color-monokai-comment);
  --dv-inactivegroup-visiblepanel-tab-color: rgba(248, 248, 242, 0.5);
  --dv-inactivegroup-hiddenpanel-tab-color: rgba(117, 113, 94, 0.5);
  --dv-separator-border: var(--dv-color-monokai-bg-light);
  --dv-paneview-header-border-color: var(--dv-color-monokai-bg-light);
  --dv-paneview-active-outline-color: var(--dv-color-monokai-green);
  --dv-active-sash-color: var(--dv-color-monokai-green);
  --dv-scrollbar-background-color: rgba(117, 113, 94, 0.5);
}
.dockview-theme-monokai .dv-groupview.dv-active-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab {
  position: relative;
}
.dockview-theme-monokai .dv-groupview.dv-active-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab::after {
  position: absolute;
  left: 0px;
  bottom: 0px;
  content: "";
  width: 100%;
  height: 2px;
  background-color: var(--dv-color-monokai-green);
  z-index: 999;
}
.dockview-theme-monokai .dv-groupview.dv-inactive-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab {
  position: relative;
}
.dockview-theme-monokai .dv-groupview.dv-inactive-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab::after {
  position: absolute;
  left: 0px;
  bottom: 0px;
  content: "";
  width: 100%;
  height: 2px;
  background-color: rgba(166, 226, 46, 0.35);
  z-index: 999;
}

.dockview-theme-solarized-light {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
}
.dockview-theme-solarized-light .dv-drop-target-container .dv-drop-target-anchor.dv-drop-target-anchor-container-changed {
  opacity: 0;
  transition: none;
}
.dockview-theme-solarized-light {
  color-scheme: light;
  --dv-color-sol-base3: #fdf6e3;
  --dv-color-sol-base2: #eee8d5;
  --dv-color-sol-base1: #93a1a1;
  --dv-color-sol-base00: #657b83;
  --dv-color-sol-base01: #586e75;
  --dv-color-sol-blue: #268bd2;
  --dv-group-view-background-color: var(--dv-color-sol-base3);
  --dv-tabs-and-actions-container-background-color: var(--dv-color-sol-base2);
  --dv-activegroup-visiblepanel-tab-background-color: var(
      --dv-color-sol-base3
  );
  --dv-activegroup-hiddenpanel-tab-background-color: #e8e2d0;
  --dv-inactivegroup-visiblepanel-tab-background-color: var(
      --dv-color-sol-base3
  );
  --dv-inactivegroup-hiddenpanel-tab-background-color: #e8e2d0;
  --dv-activegroup-visiblepanel-tab-color: var(--dv-color-sol-base01);
  --dv-activegroup-hiddenpanel-tab-color: var(--dv-color-sol-base00);
  --dv-inactivegroup-visiblepanel-tab-color: var(--dv-color-sol-base1);
  --dv-inactivegroup-hiddenpanel-tab-color: rgba(147, 161, 161, 0.6);
  --dv-separator-border: var(--dv-color-sol-base2);
  --dv-paneview-header-border-color: var(--dv-color-sol-base2);
  --dv-paneview-active-outline-color: var(--dv-color-sol-blue);
  --dv-active-sash-color: var(--dv-color-sol-blue);
  --dv-scrollbar-background-color: rgba(101, 123, 131, 0.25);
  --dv-drag-over-background-color: rgba(38, 139, 210, 0.15);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.08);
  --dv-floating-border: 1px solid rgba(0, 0, 0, 0.1);
}

.dockview-theme-solarized-light-spaced {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
  --dv-spacing-padding: 10px;
  --dv-tab-font-size: 12px;
  --dv-border-radius: 12px;
  --dv-tab-margin-block: 0.5rem;
  --dv-tab-margin-inline: 0.25rem;
  --dv-tab-margin: var(--dv-tab-margin-block) var(--dv-tab-margin-inline);
  --dv-tabs-and-actions-container-height: 44px;
  --dv-tab-border-radius: 8px;
  --dv-sash-border-radius: 4px;
  --dv-dropdown-border-radius: 8px;
  --dv-tab-close-icon-size: 8px;
  --dv-floating-group-border: 2px solid var(--dv-group-view-background-color);
  --dv-floating-titlebar-background-color: var(
      --dv-group-view-background-color
  );
  --dv-floating-titlebar-border-bottom: none;
  box-sizing: border-box;
  padding: var(--dv-spacing-padding);
  background-color: var(--dv-group-view-background-color);
}
.dockview-theme-solarized-light-spaced .dv-dockview {
  padding: 0;
}
.dockview-theme-solarized-light-spaced .dv-resize-container:has(> .dv-groupview) {
  border-radius: 8px;
}
.dockview-theme-solarized-light-spaced .dv-sash {
  border-radius: var(--dv-sash-border-radius);
}
.dockview-theme-solarized-light-spaced .dv-drop-target-anchor {
  border-radius: calc(var(--dv-border-radius) / 4);
}
.dockview-theme-solarized-light-spaced .dv-drop-target-anchor.dv-drop-target-content {
  border-radius: var(--dv-border-radius);
}
.dockview-theme-solarized-light-spaced .dv-resize-container {
  border-radius: var(--dv-border-radius) !important;
  border: none;
}
.dockview-theme-solarized-light-spaced .dv-resize-container .dv-groupview {
  border: var(--dv-floating-group-border);
}
.dockview-theme-solarized-light-spaced .dv-resize-container > .dv-grid-view {
  box-sizing: border-box;
  padding: var(--dv-spacing-padding);
}
.dockview-theme-solarized-light-spaced .dv-resize-container-with-titlebar > .dv-grid-view {
  padding-top: 0;
}
.dockview-theme-solarized-light-spaced .dv-resize-container-with-titlebar > .dv-floating-titlebar {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-solarized-light-spaced .dv-tabs-overflow-container,
.dockview-theme-solarized-light-spaced .dv-tabs-overflow-dropdown-default {
  border-radius: var(--dv-dropdown-border-radius);
  height: unset !important;
}
.dockview-theme-solarized-light-spaced .dv-render-overlay {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-solarized-light-spaced .dv-tab {
  border-radius: var(--dv-tab-border-radius);
}
.dockview-theme-solarized-light-spaced .dv-tab .dv-svg {
  height: var(--dv-tab-close-icon-size);
  width: var(--dv-tab-close-icon-size);
}
.dockview-theme-solarized-light-spaced .dv-tabs-container--wrap:not(.dv-tabs-container-vertical) .dv-tab {
  height: calc(var(--dv-tabs-and-actions-container-height) - 2 * var(--dv-tab-margin-block));
}
.dockview-theme-solarized-light-spaced .dv-tabs-container-vertical .dv-tab {
  margin: var(--dv-tab-margin-inline) var(--dv-tab-margin-block);
}
.dockview-theme-solarized-light-spaced .dv-tabs-container--wrap.dv-tabs-container-vertical .dv-tab {
  width: calc(var(--dv-tabs-and-actions-container-height) - 2 * var(--dv-tab-margin-block));
}
.dockview-theme-solarized-light-spaced .dv-groupview {
  border-radius: var(--dv-border-radius);
}
.dockview-theme-solarized-light-spaced .dv-groupview .dv-tabs-and-actions-container {
  padding: 0px calc(var(--dv-border-radius) / 2);
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-solarized-light-spaced .dv-groupview .dv-tabs-and-actions-container.dv-groupview-header-vertical {
  padding: calc(var(--dv-border-radius) / 2) 0;
}
.dockview-theme-solarized-light-spaced .dv-groupview .dv-content-container {
  background-color: var(--dv-tabs-and-actions-container-background-color);
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-solarized-light-spaced .dv-groupview.dv-groupview-header-bottom > .dv-tabs-and-actions-container {
  border-radius: 0 0 var(--dv-border-radius) var(--dv-border-radius);
}
.dockview-theme-solarized-light-spaced .dv-groupview.dv-groupview-header-bottom > .dv-content-container {
  border-radius: var(--dv-border-radius) var(--dv-border-radius) 0 0;
}
.dockview-theme-solarized-light-spaced .dv-groupview.dv-groupview-header-left > .dv-tabs-and-actions-container {
  border-radius: var(--dv-border-radius) 0 0 var(--dv-border-radius);
}
.dockview-theme-solarized-light-spaced .dv-groupview.dv-groupview-header-left > .dv-content-container {
  border-radius: 0 var(--dv-border-radius) var(--dv-border-radius) 0;
}
.dockview-theme-solarized-light-spaced .dv-groupview.dv-groupview-header-right > .dv-tabs-and-actions-container {
  border-radius: 0 var(--dv-border-radius) var(--dv-border-radius) 0;
}
.dockview-theme-solarized-light-spaced .dv-groupview.dv-groupview-header-right > .dv-content-container {
  border-radius: var(--dv-border-radius) 0 0 var(--dv-border-radius);
}
.dockview-theme-solarized-light-spaced .dv-groupview.dv-edge-tool-window .dv-edge-peek-header {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-solarized-light-spaced .dv-groupview.dv-edge-tool-window .dv-content-container {
  border-radius: 0;
}
.dockview-theme-solarized-light-spaced .dv-groupview.dv-edge-tool-window .dv-tabs-and-actions-container {
  border-top-left-radius: 0;
  border-top-right-radius: 0;
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-solarized-light-spaced .dv-edge-peek {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-solarized-light-spaced .dv-edge-peek-clip {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-solarized-light-spaced .dv-edge-peek-header {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-solarized-light-spaced {
  color-scheme: light;
  --dv-color-sol-base3: #fdf6e3;
  --dv-color-sol-base2: #eee8d5;
  --dv-color-sol-base1: #93a1a1;
  --dv-color-sol-base00: #657b83;
  --dv-color-sol-base01: #586e75;
  --dv-color-sol-blue: #268bd2;
  --dv-drag-over-background-color: rgba(38, 139, 210, 0.1);
  --dv-group-view-background-color: var(--dv-color-sol-base2);
  --dv-tabs-and-actions-container-background-color: var(--dv-color-sol-base3);
  --dv-activegroup-visiblepanel-tab-background-color: #e8e2d0;
  --dv-activegroup-hiddenpanel-tab-background-color: var(
      --dv-color-sol-base3
  );
  --dv-inactivegroup-visiblepanel-tab-background-color: #e8e2d0;
  --dv-inactivegroup-hiddenpanel-tab-background-color: var(
      --dv-color-sol-base3
  );
  --dv-activegroup-visiblepanel-tab-color: var(--dv-color-sol-base01);
  --dv-activegroup-hiddenpanel-tab-color: var(--dv-color-sol-base00);
  --dv-inactivegroup-visiblepanel-tab-color: var(--dv-color-sol-base1);
  --dv-inactivegroup-hiddenpanel-tab-color: rgba(147, 161, 161, 0.6);
  --dv-separator-border: transparent;
  --dv-paneview-header-border-color: var(--dv-color-sol-base2);
  --dv-paneview-active-outline-color: var(--dv-color-sol-blue);
  --dv-active-sash-color: var(--dv-color-sol-blue);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.08);
  --dv-floating-border: 1px solid rgba(0, 0, 0, 0.1);
  --dv-scrollbar-background-color: rgba(101, 123, 131, 0.25);
  --dv-floating-group-border: 2px solid rgba(238, 232, 213, 0.5);
}

.dockview-theme-github-dark {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
}
.dockview-theme-github-dark .dv-drop-target-container .dv-drop-target-anchor.dv-drop-target-anchor-container-changed {
  opacity: 0;
  transition: none;
}
.dockview-theme-github-dark {
  color-scheme: dark;
  --dv-color-gh-canvas-default: #0d1117;
  --dv-color-gh-canvas-subtle: #161b22;
  --dv-color-gh-canvas-inset: #010409;
  --dv-color-gh-border: #30363d;
  --dv-color-gh-border-muted: #21262d;
  --dv-color-gh-fg-default: #e6edf3;
  --dv-color-gh-fg-muted: #8b949e;
  --dv-color-gh-fg-subtle: #6e7681;
  --dv-color-gh-accent: #58a6ff;
  --dv-group-view-background-color: var(--dv-color-gh-canvas-default);
  --dv-tabs-and-actions-container-background-color: var(
      --dv-color-gh-canvas-subtle
  );
  --dv-activegroup-visiblepanel-tab-background-color: var(
      --dv-color-gh-canvas-default
  );
  --dv-activegroup-hiddenpanel-tab-background-color: var(
      --dv-color-gh-canvas-subtle
  );
  --dv-inactivegroup-visiblepanel-tab-background-color: var(
      --dv-color-gh-canvas-default
  );
  --dv-inactivegroup-hiddenpanel-tab-background-color: var(
      --dv-color-gh-canvas-subtle
  );
  --dv-activegroup-visiblepanel-tab-color: var(--dv-color-gh-fg-default);
  --dv-activegroup-hiddenpanel-tab-color: var(--dv-color-gh-fg-muted);
  --dv-inactivegroup-visiblepanel-tab-color: var(--dv-color-gh-fg-subtle);
  --dv-inactivegroup-hiddenpanel-tab-color: rgba(110, 118, 129, 0.5);
  --dv-separator-border: var(--dv-color-gh-border);
  --dv-paneview-header-border-color: var(--dv-color-gh-border);
  --dv-paneview-active-outline-color: var(--dv-color-gh-accent);
  --dv-active-sash-color: var(--dv-color-gh-accent);
  --dv-scrollbar-background-color: rgba(48, 54, 61, 0.7);
  --dv-drag-over-background-color: rgba(88, 166, 255, 0.15);
}

.dockview-theme-github-dark-spaced {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
  --dv-spacing-padding: 10px;
  --dv-tab-font-size: 12px;
  --dv-border-radius: 12px;
  --dv-tab-margin-block: 0.5rem;
  --dv-tab-margin-inline: 0.25rem;
  --dv-tab-margin: var(--dv-tab-margin-block) var(--dv-tab-margin-inline);
  --dv-tabs-and-actions-container-height: 44px;
  --dv-tab-border-radius: 8px;
  --dv-sash-border-radius: 4px;
  --dv-dropdown-border-radius: 8px;
  --dv-tab-close-icon-size: 8px;
  --dv-floating-group-border: 2px solid var(--dv-group-view-background-color);
  --dv-floating-titlebar-background-color: var(
      --dv-group-view-background-color
  );
  --dv-floating-titlebar-border-bottom: none;
  box-sizing: border-box;
  padding: var(--dv-spacing-padding);
  background-color: var(--dv-group-view-background-color);
}
.dockview-theme-github-dark-spaced .dv-dockview {
  padding: 0;
}
.dockview-theme-github-dark-spaced .dv-resize-container:has(> .dv-groupview) {
  border-radius: 8px;
}
.dockview-theme-github-dark-spaced .dv-sash {
  border-radius: var(--dv-sash-border-radius);
}
.dockview-theme-github-dark-spaced .dv-drop-target-anchor {
  border-radius: calc(var(--dv-border-radius) / 4);
}
.dockview-theme-github-dark-spaced .dv-drop-target-anchor.dv-drop-target-content {
  border-radius: var(--dv-border-radius);
}
.dockview-theme-github-dark-spaced .dv-resize-container {
  border-radius: var(--dv-border-radius) !important;
  border: none;
}
.dockview-theme-github-dark-spaced .dv-resize-container .dv-groupview {
  border: var(--dv-floating-group-border);
}
.dockview-theme-github-dark-spaced .dv-resize-container > .dv-grid-view {
  box-sizing: border-box;
  padding: var(--dv-spacing-padding);
}
.dockview-theme-github-dark-spaced .dv-resize-container-with-titlebar > .dv-grid-view {
  padding-top: 0;
}
.dockview-theme-github-dark-spaced .dv-resize-container-with-titlebar > .dv-floating-titlebar {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-dark-spaced .dv-tabs-overflow-container,
.dockview-theme-github-dark-spaced .dv-tabs-overflow-dropdown-default {
  border-radius: var(--dv-dropdown-border-radius);
  height: unset !important;
}
.dockview-theme-github-dark-spaced .dv-render-overlay {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-dark-spaced .dv-tab {
  border-radius: var(--dv-tab-border-radius);
}
.dockview-theme-github-dark-spaced .dv-tab .dv-svg {
  height: var(--dv-tab-close-icon-size);
  width: var(--dv-tab-close-icon-size);
}
.dockview-theme-github-dark-spaced .dv-tabs-container--wrap:not(.dv-tabs-container-vertical) .dv-tab {
  height: calc(var(--dv-tabs-and-actions-container-height) - 2 * var(--dv-tab-margin-block));
}
.dockview-theme-github-dark-spaced .dv-tabs-container-vertical .dv-tab {
  margin: var(--dv-tab-margin-inline) var(--dv-tab-margin-block);
}
.dockview-theme-github-dark-spaced .dv-tabs-container--wrap.dv-tabs-container-vertical .dv-tab {
  width: calc(var(--dv-tabs-and-actions-container-height) - 2 * var(--dv-tab-margin-block));
}
.dockview-theme-github-dark-spaced .dv-groupview {
  border-radius: var(--dv-border-radius);
}
.dockview-theme-github-dark-spaced .dv-groupview .dv-tabs-and-actions-container {
  padding: 0px calc(var(--dv-border-radius) / 2);
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-dark-spaced .dv-groupview .dv-tabs-and-actions-container.dv-groupview-header-vertical {
  padding: calc(var(--dv-border-radius) / 2) 0;
}
.dockview-theme-github-dark-spaced .dv-groupview .dv-content-container {
  background-color: var(--dv-tabs-and-actions-container-background-color);
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-dark-spaced .dv-groupview.dv-groupview-header-bottom > .dv-tabs-and-actions-container {
  border-radius: 0 0 var(--dv-border-radius) var(--dv-border-radius);
}
.dockview-theme-github-dark-spaced .dv-groupview.dv-groupview-header-bottom > .dv-content-container {
  border-radius: var(--dv-border-radius) var(--dv-border-radius) 0 0;
}
.dockview-theme-github-dark-spaced .dv-groupview.dv-groupview-header-left > .dv-tabs-and-actions-container {
  border-radius: var(--dv-border-radius) 0 0 var(--dv-border-radius);
}
.dockview-theme-github-dark-spaced .dv-groupview.dv-groupview-header-left > .dv-content-container {
  border-radius: 0 var(--dv-border-radius) var(--dv-border-radius) 0;
}
.dockview-theme-github-dark-spaced .dv-groupview.dv-groupview-header-right > .dv-tabs-and-actions-container {
  border-radius: 0 var(--dv-border-radius) var(--dv-border-radius) 0;
}
.dockview-theme-github-dark-spaced .dv-groupview.dv-groupview-header-right > .dv-content-container {
  border-radius: var(--dv-border-radius) 0 0 var(--dv-border-radius);
}
.dockview-theme-github-dark-spaced .dv-groupview.dv-edge-tool-window .dv-edge-peek-header {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-dark-spaced .dv-groupview.dv-edge-tool-window .dv-content-container {
  border-radius: 0;
}
.dockview-theme-github-dark-spaced .dv-groupview.dv-edge-tool-window .dv-tabs-and-actions-container {
  border-top-left-radius: 0;
  border-top-right-radius: 0;
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-dark-spaced .dv-edge-peek {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-dark-spaced .dv-edge-peek-clip {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-dark-spaced .dv-edge-peek-header {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-dark-spaced {
  color-scheme: dark;
  --dv-color-gh-canvas-default: #0d1117;
  --dv-color-gh-canvas-subtle: #161b22;
  --dv-color-gh-canvas-inset: #010409;
  --dv-color-gh-border: #30363d;
  --dv-color-gh-border-muted: #21262d;
  --dv-color-gh-fg-default: #e6edf3;
  --dv-color-gh-fg-muted: #8b949e;
  --dv-color-gh-fg-subtle: #6e7681;
  --dv-color-gh-accent: #58a6ff;
  --dv-drag-over-background-color: rgba(88, 166, 255, 0.1);
  --dv-group-view-background-color: var(--dv-color-gh-canvas-inset);
  --dv-tabs-and-actions-container-background-color: var(
      --dv-color-gh-canvas-subtle
  );
  --dv-activegroup-visiblepanel-tab-background-color: var(
      --dv-color-gh-border
  );
  --dv-activegroup-hiddenpanel-tab-background-color: var(
      --dv-color-gh-canvas-subtle
  );
  --dv-inactivegroup-visiblepanel-tab-background-color: var(
      --dv-color-gh-border
  );
  --dv-inactivegroup-hiddenpanel-tab-background-color: var(
      --dv-color-gh-canvas-subtle
  );
  --dv-activegroup-visiblepanel-tab-color: var(--dv-color-gh-fg-default);
  --dv-activegroup-hiddenpanel-tab-color: var(--dv-color-gh-fg-muted);
  --dv-inactivegroup-visiblepanel-tab-color: var(--dv-color-gh-fg-subtle);
  --dv-inactivegroup-hiddenpanel-tab-color: rgba(110, 118, 129, 0.5);
  --dv-separator-border: transparent;
  --dv-paneview-header-border-color: var(--dv-color-gh-border);
  --dv-paneview-active-outline-color: var(--dv-color-gh-accent);
  --dv-active-sash-color: var(--dv-color-gh-accent);
  --dv-scrollbar-background-color: rgba(48, 54, 61, 0.7);
  --dv-floating-group-border: 2px solid var(--dv-color-gh-canvas-inset);
}

.dockview-theme-github-light {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
}
.dockview-theme-github-light .dv-drop-target-container .dv-drop-target-anchor.dv-drop-target-anchor-container-changed {
  opacity: 0;
  transition: none;
}
.dockview-theme-github-light {
  color-scheme: light;
  --dv-color-gh-light-canvas-default: #ffffff;
  --dv-color-gh-light-canvas-subtle: #f6f8fa;
  --dv-color-gh-light-canvas-inset: #f0f6ff;
  --dv-color-gh-light-border: #d0d7de;
  --dv-color-gh-light-fg-default: #1f2328;
  --dv-color-gh-light-fg-muted: #656d76;
  --dv-color-gh-light-fg-subtle: #6e7781;
  --dv-color-gh-light-accent: #0969da;
  --dv-group-view-background-color: var(--dv-color-gh-light-canvas-default);
  --dv-tabs-and-actions-container-background-color: var(
      --dv-color-gh-light-canvas-subtle
  );
  --dv-activegroup-visiblepanel-tab-background-color: var(
      --dv-color-gh-light-canvas-default
  );
  --dv-activegroup-hiddenpanel-tab-background-color: var(
      --dv-color-gh-light-canvas-subtle
  );
  --dv-inactivegroup-visiblepanel-tab-background-color: var(
      --dv-color-gh-light-canvas-default
  );
  --dv-inactivegroup-hiddenpanel-tab-background-color: var(
      --dv-color-gh-light-canvas-subtle
  );
  --dv-activegroup-visiblepanel-tab-color: var(
      --dv-color-gh-light-fg-default
  );
  --dv-activegroup-hiddenpanel-tab-color: var(--dv-color-gh-light-fg-muted);
  --dv-inactivegroup-visiblepanel-tab-color: var(
      --dv-color-gh-light-fg-subtle
  );
  --dv-inactivegroup-hiddenpanel-tab-color: rgba(110, 118, 129, 0.4);
  --dv-separator-border: var(--dv-color-gh-light-border);
  --dv-paneview-header-border-color: var(--dv-color-gh-light-border);
  --dv-paneview-active-outline-color: var(--dv-color-gh-light-accent);
  --dv-active-sash-color: var(--dv-color-gh-light-accent);
  --dv-scrollbar-background-color: rgba(208, 215, 222, 0.5);
  --dv-drag-over-background-color: rgba(9, 105, 218, 0.1);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.08);
  --dv-floating-border: 1px solid rgba(0, 0, 0, 0.1);
}

.dockview-theme-github-light-spaced {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
  --dv-spacing-padding: 10px;
  --dv-tab-font-size: 12px;
  --dv-border-radius: 12px;
  --dv-tab-margin-block: 0.5rem;
  --dv-tab-margin-inline: 0.25rem;
  --dv-tab-margin: var(--dv-tab-margin-block) var(--dv-tab-margin-inline);
  --dv-tabs-and-actions-container-height: 44px;
  --dv-tab-border-radius: 8px;
  --dv-sash-border-radius: 4px;
  --dv-dropdown-border-radius: 8px;
  --dv-tab-close-icon-size: 8px;
  --dv-floating-group-border: 2px solid var(--dv-group-view-background-color);
  --dv-floating-titlebar-background-color: var(
      --dv-group-view-background-color
  );
  --dv-floating-titlebar-border-bottom: none;
  box-sizing: border-box;
  padding: var(--dv-spacing-padding);
  background-color: var(--dv-group-view-background-color);
}
.dockview-theme-github-light-spaced .dv-dockview {
  padding: 0;
}
.dockview-theme-github-light-spaced .dv-resize-container:has(> .dv-groupview) {
  border-radius: 8px;
}
.dockview-theme-github-light-spaced .dv-sash {
  border-radius: var(--dv-sash-border-radius);
}
.dockview-theme-github-light-spaced .dv-drop-target-anchor {
  border-radius: calc(var(--dv-border-radius) / 4);
}
.dockview-theme-github-light-spaced .dv-drop-target-anchor.dv-drop-target-content {
  border-radius: var(--dv-border-radius);
}
.dockview-theme-github-light-spaced .dv-resize-container {
  border-radius: var(--dv-border-radius) !important;
  border: none;
}
.dockview-theme-github-light-spaced .dv-resize-container .dv-groupview {
  border: var(--dv-floating-group-border);
}
.dockview-theme-github-light-spaced .dv-resize-container > .dv-grid-view {
  box-sizing: border-box;
  padding: var(--dv-spacing-padding);
}
.dockview-theme-github-light-spaced .dv-resize-container-with-titlebar > .dv-grid-view {
  padding-top: 0;
}
.dockview-theme-github-light-spaced .dv-resize-container-with-titlebar > .dv-floating-titlebar {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-light-spaced .dv-tabs-overflow-container,
.dockview-theme-github-light-spaced .dv-tabs-overflow-dropdown-default {
  border-radius: var(--dv-dropdown-border-radius);
  height: unset !important;
}
.dockview-theme-github-light-spaced .dv-render-overlay {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-light-spaced .dv-tab {
  border-radius: var(--dv-tab-border-radius);
}
.dockview-theme-github-light-spaced .dv-tab .dv-svg {
  height: var(--dv-tab-close-icon-size);
  width: var(--dv-tab-close-icon-size);
}
.dockview-theme-github-light-spaced .dv-tabs-container--wrap:not(.dv-tabs-container-vertical) .dv-tab {
  height: calc(var(--dv-tabs-and-actions-container-height) - 2 * var(--dv-tab-margin-block));
}
.dockview-theme-github-light-spaced .dv-tabs-container-vertical .dv-tab {
  margin: var(--dv-tab-margin-inline) var(--dv-tab-margin-block);
}
.dockview-theme-github-light-spaced .dv-tabs-container--wrap.dv-tabs-container-vertical .dv-tab {
  width: calc(var(--dv-tabs-and-actions-container-height) - 2 * var(--dv-tab-margin-block));
}
.dockview-theme-github-light-spaced .dv-groupview {
  border-radius: var(--dv-border-radius);
}
.dockview-theme-github-light-spaced .dv-groupview .dv-tabs-and-actions-container {
  padding: 0px calc(var(--dv-border-radius) / 2);
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-light-spaced .dv-groupview .dv-tabs-and-actions-container.dv-groupview-header-vertical {
  padding: calc(var(--dv-border-radius) / 2) 0;
}
.dockview-theme-github-light-spaced .dv-groupview .dv-content-container {
  background-color: var(--dv-tabs-and-actions-container-background-color);
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-light-spaced .dv-groupview.dv-groupview-header-bottom > .dv-tabs-and-actions-container {
  border-radius: 0 0 var(--dv-border-radius) var(--dv-border-radius);
}
.dockview-theme-github-light-spaced .dv-groupview.dv-groupview-header-bottom > .dv-content-container {
  border-radius: var(--dv-border-radius) var(--dv-border-radius) 0 0;
}
.dockview-theme-github-light-spaced .dv-groupview.dv-groupview-header-left > .dv-tabs-and-actions-container {
  border-radius: var(--dv-border-radius) 0 0 var(--dv-border-radius);
}
.dockview-theme-github-light-spaced .dv-groupview.dv-groupview-header-left > .dv-content-container {
  border-radius: 0 var(--dv-border-radius) var(--dv-border-radius) 0;
}
.dockview-theme-github-light-spaced .dv-groupview.dv-groupview-header-right > .dv-tabs-and-actions-container {
  border-radius: 0 var(--dv-border-radius) var(--dv-border-radius) 0;
}
.dockview-theme-github-light-spaced .dv-groupview.dv-groupview-header-right > .dv-content-container {
  border-radius: var(--dv-border-radius) 0 0 var(--dv-border-radius);
}
.dockview-theme-github-light-spaced .dv-groupview.dv-edge-tool-window .dv-edge-peek-header {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-light-spaced .dv-groupview.dv-edge-tool-window .dv-content-container {
  border-radius: 0;
}
.dockview-theme-github-light-spaced .dv-groupview.dv-edge-tool-window .dv-tabs-and-actions-container {
  border-top-left-radius: 0;
  border-top-right-radius: 0;
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-light-spaced .dv-edge-peek {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-light-spaced .dv-edge-peek-clip {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-light-spaced .dv-edge-peek-header {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-github-light-spaced {
  color-scheme: light;
  --dv-color-gh-light-canvas-default: #ffffff;
  --dv-color-gh-light-canvas-subtle: #f6f8fa;
  --dv-color-gh-light-border: #d0d7de;
  --dv-color-gh-light-fg-default: #1f2328;
  --dv-color-gh-light-fg-muted: #656d76;
  --dv-color-gh-light-fg-subtle: #6e7781;
  --dv-color-gh-light-accent: #0969da;
  --dv-drag-over-background-color: rgba(9, 105, 218, 0.08);
  --dv-group-view-background-color: var(--dv-color-gh-light-canvas-subtle);
  --dv-tabs-and-actions-container-background-color: var(
      --dv-color-gh-light-canvas-default
  );
  --dv-activegroup-visiblepanel-tab-background-color: var(
      --dv-color-gh-light-border
  );
  --dv-activegroup-hiddenpanel-tab-background-color: var(
      --dv-color-gh-light-canvas-default
  );
  --dv-inactivegroup-visiblepanel-tab-background-color: var(
      --dv-color-gh-light-border
  );
  --dv-inactivegroup-hiddenpanel-tab-background-color: var(
      --dv-color-gh-light-canvas-default
  );
  --dv-activegroup-visiblepanel-tab-color: var(
      --dv-color-gh-light-fg-default
  );
  --dv-activegroup-hiddenpanel-tab-color: var(--dv-color-gh-light-fg-muted);
  --dv-inactivegroup-visiblepanel-tab-color: var(
      --dv-color-gh-light-fg-subtle
  );
  --dv-inactivegroup-hiddenpanel-tab-color: rgba(110, 118, 129, 0.4);
  --dv-separator-border: transparent;
  --dv-paneview-header-border-color: var(--dv-color-gh-light-border);
  --dv-paneview-active-outline-color: var(--dv-color-gh-light-accent);
  --dv-active-sash-color: var(--dv-color-gh-light-accent);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.08);
  --dv-floating-border: 1px solid rgba(0, 0, 0, 0.1);
  --dv-scrollbar-background-color: rgba(208, 215, 222, 0.5);
  --dv-floating-group-border: 2px solid rgba(208, 215, 222, 0.5);
}

.dockview-theme-abyss-spaced {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
  --dv-spacing-padding: 10px;
  --dv-tab-font-size: 12px;
  --dv-border-radius: 12px;
  --dv-tab-margin-block: 0.5rem;
  --dv-tab-margin-inline: 0.25rem;
  --dv-tab-margin: var(--dv-tab-margin-block) var(--dv-tab-margin-inline);
  --dv-tabs-and-actions-container-height: 44px;
  --dv-tab-border-radius: 8px;
  --dv-sash-border-radius: 4px;
  --dv-dropdown-border-radius: 8px;
  --dv-tab-close-icon-size: 8px;
  --dv-floating-group-border: 2px solid var(--dv-group-view-background-color);
  --dv-floating-titlebar-background-color: var(
      --dv-group-view-background-color
  );
  --dv-floating-titlebar-border-bottom: none;
  box-sizing: border-box;
  padding: var(--dv-spacing-padding);
  background-color: var(--dv-group-view-background-color);
}
.dockview-theme-abyss-spaced .dv-dockview {
  padding: 0;
}
.dockview-theme-abyss-spaced .dv-resize-container:has(> .dv-groupview) {
  border-radius: 8px;
}
.dockview-theme-abyss-spaced .dv-sash {
  border-radius: var(--dv-sash-border-radius);
}
.dockview-theme-abyss-spaced .dv-drop-target-anchor {
  border-radius: calc(var(--dv-border-radius) / 4);
}
.dockview-theme-abyss-spaced .dv-drop-target-anchor.dv-drop-target-content {
  border-radius: var(--dv-border-radius);
}
.dockview-theme-abyss-spaced .dv-resize-container {
  border-radius: var(--dv-border-radius) !important;
  border: none;
}
.dockview-theme-abyss-spaced .dv-resize-container .dv-groupview {
  border: var(--dv-floating-group-border);
}
.dockview-theme-abyss-spaced .dv-resize-container > .dv-grid-view {
  box-sizing: border-box;
  padding: var(--dv-spacing-padding);
}
.dockview-theme-abyss-spaced .dv-resize-container-with-titlebar > .dv-grid-view {
  padding-top: 0;
}
.dockview-theme-abyss-spaced .dv-resize-container-with-titlebar > .dv-floating-titlebar {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-abyss-spaced .dv-tabs-overflow-container,
.dockview-theme-abyss-spaced .dv-tabs-overflow-dropdown-default {
  border-radius: var(--dv-dropdown-border-radius);
  height: unset !important;
}
.dockview-theme-abyss-spaced .dv-render-overlay {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-abyss-spaced .dv-tab {
  border-radius: var(--dv-tab-border-radius);
}
.dockview-theme-abyss-spaced .dv-tab .dv-svg {
  height: var(--dv-tab-close-icon-size);
  width: var(--dv-tab-close-icon-size);
}
.dockview-theme-abyss-spaced .dv-tabs-container--wrap:not(.dv-tabs-container-vertical) .dv-tab {
  height: calc(var(--dv-tabs-and-actions-container-height) - 2 * var(--dv-tab-margin-block));
}
.dockview-theme-abyss-spaced .dv-tabs-container-vertical .dv-tab {
  margin: var(--dv-tab-margin-inline) var(--dv-tab-margin-block);
}
.dockview-theme-abyss-spaced .dv-tabs-container--wrap.dv-tabs-container-vertical .dv-tab {
  width: calc(var(--dv-tabs-and-actions-container-height) - 2 * var(--dv-tab-margin-block));
}
.dockview-theme-abyss-spaced .dv-groupview {
  border-radius: var(--dv-border-radius);
}
.dockview-theme-abyss-spaced .dv-groupview .dv-tabs-and-actions-container {
  padding: 0px calc(var(--dv-border-radius) / 2);
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-abyss-spaced .dv-groupview .dv-tabs-and-actions-container.dv-groupview-header-vertical {
  padding: calc(var(--dv-border-radius) / 2) 0;
}
.dockview-theme-abyss-spaced .dv-groupview .dv-content-container {
  background-color: var(--dv-tabs-and-actions-container-background-color);
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-abyss-spaced .dv-groupview.dv-groupview-header-bottom > .dv-tabs-and-actions-container {
  border-radius: 0 0 var(--dv-border-radius) var(--dv-border-radius);
}
.dockview-theme-abyss-spaced .dv-groupview.dv-groupview-header-bottom > .dv-content-container {
  border-radius: var(--dv-border-radius) var(--dv-border-radius) 0 0;
}
.dockview-theme-abyss-spaced .dv-groupview.dv-groupview-header-left > .dv-tabs-and-actions-container {
  border-radius: var(--dv-border-radius) 0 0 var(--dv-border-radius);
}
.dockview-theme-abyss-spaced .dv-groupview.dv-groupview-header-left > .dv-content-container {
  border-radius: 0 var(--dv-border-radius) var(--dv-border-radius) 0;
}
.dockview-theme-abyss-spaced .dv-groupview.dv-groupview-header-right > .dv-tabs-and-actions-container {
  border-radius: 0 var(--dv-border-radius) var(--dv-border-radius) 0;
}
.dockview-theme-abyss-spaced .dv-groupview.dv-groupview-header-right > .dv-content-container {
  border-radius: var(--dv-border-radius) 0 0 var(--dv-border-radius);
}
.dockview-theme-abyss-spaced .dv-groupview.dv-edge-tool-window .dv-edge-peek-header {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-abyss-spaced .dv-groupview.dv-edge-tool-window .dv-content-container {
  border-radius: 0;
}
.dockview-theme-abyss-spaced .dv-groupview.dv-edge-tool-window .dv-tabs-and-actions-container {
  border-top-left-radius: 0;
  border-top-right-radius: 0;
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-abyss-spaced .dv-edge-peek {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-abyss-spaced .dv-edge-peek-clip {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-abyss-spaced .dv-edge-peek-header {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-abyss-spaced {
  color-scheme: dark;
  --dv-color-abyss-dark: rgb(11, 6, 17);
  --dv-color-abyss: #16121f;
  --dv-color-abyss-light: #201d2b;
  --dv-color-abyss-lighter: #2a2837;
  --dv-color-abyss-accent: rgb(91, 30, 207);
  --dv-color-abyss-primary-text: white;
  --dv-color-abyss-secondary-text: rgb(148, 151, 169);
  --dv-drag-over-background-color: '';
  --dv-group-view-background-color: var(--dv-color-abyss-dark);
  --dv-tabs-and-actions-container-background-color: var(--dv-color-abyss);
  --dv-activegroup-visiblepanel-tab-background-color: var(
      --dv-color-abyss-lighter
  );
  --dv-activegroup-hiddenpanel-tab-background-color: var(
      --dv-color-abyss-light
  );
  --dv-inactivegroup-visiblepanel-tab-background-color: var(
      --dv-color-abyss-lighter
  );
  --dv-inactivegroup-hiddenpanel-tab-background-color: var(
      --dv-color-abyss-light
  );
  --dv-tab-divider-color: transparent;
  --dv-activegroup-visiblepanel-tab-color: var(--dv-color-abyss-primary-text);
  --dv-activegroup-hiddenpanel-tab-color: var(
      --dv-color-abyss-secondary-text
  );
  --dv-inactivegroup-visiblepanel-tab-color: var(
      --dv-color-abyss-primary-text
  );
  --dv-inactivegroup-hiddenpanel-tab-color: var(
      --dv-color-abyss-secondary-text
  );
  --dv-separator-border: transparent;
  --dv-paneview-header-border-color: rgb(51, 51, 51);
  --dv-active-sash-color: var(--dv-color-abyss-accent);
  --dv-floating-group-border: 2px solid var(--dv-color-abyss-dark);
}

.dockview-theme-light-spaced {
  --dv-paneview-active-outline-color: dodgerblue;
  --dv-tabs-and-actions-container-font-size: 13px;
  --dv-tabs-and-actions-container-height: 35px;
  --dv-drag-over-background-color: rgba(83, 89, 93, 0.5);
  --dv-drag-over-border-color: transparent;
  --dv-edge-dock-indicator-color: rgba(56, 139, 253, 0.9);
  --dv-edge-drop-strip-size: 8px;
  --dv-tabs-container-scrollbar-color: #888;
  --dv-icon-hover-background-color: rgba(90, 93, 94, 0.31);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.25);
  --dv-floating-border: 1px solid rgba(255, 255, 255, 0.1);
  --dv-overlay-z-index: 999;
  --dv-tab-font-size: inherit;
  --dv-border-radius: 0px;
  --dv-tab-margin: 0;
  --dv-sash-color: transparent;
  --dv-active-sash-color: transparent;
  --dv-active-sash-transition-duration: 0.1s;
  --dv-active-sash-transition-delay: 0.5s;
  --dv-spacing-padding: 0px;
  --dv-tab-border-radius: 0px;
  --dv-sash-border-radius: 0px;
  --dv-dropdown-border-radius: 0px;
  --dv-tab-close-icon-size: inherit;
  --dv-floating-group-border: none;
  --dv-drag-over-border: none;
  --dv-floating-group-dragging-opacity: 0.5;
  --dv-floating-titlebar-height: 22px;
  --dv-floating-titlebar-background-color: var(
      --dv-tabs-and-actions-container-background-color
  );
  --dv-floating-titlebar-border-bottom: var(--dv-floating-border);
  --dv-tab-group-color-grey: #5f6368;
  --dv-tab-group-color-blue: #1a73e8;
  --dv-tab-group-color-red: #d93025;
  --dv-tab-group-color-yellow: #f9ab00;
  --dv-tab-group-color-green: #188038;
  --dv-tab-group-color-pink: #d01884;
  --dv-tab-group-color-purple: #a142f4;
  --dv-tab-group-color-cyan: #007b83;
  --dv-tab-group-color-orange: #e8710a;
  --dv-tab-group-chip-padding: 4px 8px;
  --dv-tab-group-chip-border-radius: 6px;
  --dv-tab-group-chip-font-size: 11px;
  --dv-tab-group-line-height: 2px;
  --dv-tab-group-line-opacity: 0.6;
  --dv-spacing-padding: 10px;
  --dv-tab-font-size: 12px;
  --dv-border-radius: 12px;
  --dv-tab-margin-block: 0.5rem;
  --dv-tab-margin-inline: 0.25rem;
  --dv-tab-margin: var(--dv-tab-margin-block) var(--dv-tab-margin-inline);
  --dv-tabs-and-actions-container-height: 44px;
  --dv-tab-border-radius: 8px;
  --dv-sash-border-radius: 4px;
  --dv-dropdown-border-radius: 8px;
  --dv-tab-close-icon-size: 8px;
  --dv-floating-group-border: 2px solid var(--dv-group-view-background-color);
  --dv-floating-titlebar-background-color: var(
      --dv-group-view-background-color
  );
  --dv-floating-titlebar-border-bottom: none;
  box-sizing: border-box;
  padding: var(--dv-spacing-padding);
  background-color: var(--dv-group-view-background-color);
}
.dockview-theme-light-spaced .dv-dockview {
  padding: 0;
}
.dockview-theme-light-spaced .dv-resize-container:has(> .dv-groupview) {
  border-radius: 8px;
}
.dockview-theme-light-spaced .dv-sash {
  border-radius: var(--dv-sash-border-radius);
}
.dockview-theme-light-spaced .dv-drop-target-anchor {
  border-radius: calc(var(--dv-border-radius) / 4);
}
.dockview-theme-light-spaced .dv-drop-target-anchor.dv-drop-target-content {
  border-radius: var(--dv-border-radius);
}
.dockview-theme-light-spaced .dv-resize-container {
  border-radius: var(--dv-border-radius) !important;
  border: none;
}
.dockview-theme-light-spaced .dv-resize-container .dv-groupview {
  border: var(--dv-floating-group-border);
}
.dockview-theme-light-spaced .dv-resize-container > .dv-grid-view {
  box-sizing: border-box;
  padding: var(--dv-spacing-padding);
}
.dockview-theme-light-spaced .dv-resize-container-with-titlebar > .dv-grid-view {
  padding-top: 0;
}
.dockview-theme-light-spaced .dv-resize-container-with-titlebar > .dv-floating-titlebar {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-light-spaced .dv-tabs-overflow-container,
.dockview-theme-light-spaced .dv-tabs-overflow-dropdown-default {
  border-radius: var(--dv-dropdown-border-radius);
  height: unset !important;
}
.dockview-theme-light-spaced .dv-render-overlay {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-light-spaced .dv-tab {
  border-radius: var(--dv-tab-border-radius);
}
.dockview-theme-light-spaced .dv-tab .dv-svg {
  height: var(--dv-tab-close-icon-size);
  width: var(--dv-tab-close-icon-size);
}
.dockview-theme-light-spaced .dv-tabs-container--wrap:not(.dv-tabs-container-vertical) .dv-tab {
  height: calc(var(--dv-tabs-and-actions-container-height) - 2 * var(--dv-tab-margin-block));
}
.dockview-theme-light-spaced .dv-tabs-container-vertical .dv-tab {
  margin: var(--dv-tab-margin-inline) var(--dv-tab-margin-block);
}
.dockview-theme-light-spaced .dv-tabs-container--wrap.dv-tabs-container-vertical .dv-tab {
  width: calc(var(--dv-tabs-and-actions-container-height) - 2 * var(--dv-tab-margin-block));
}
.dockview-theme-light-spaced .dv-groupview {
  border-radius: var(--dv-border-radius);
}
.dockview-theme-light-spaced .dv-groupview .dv-tabs-and-actions-container {
  padding: 0px calc(var(--dv-border-radius) / 2);
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-light-spaced .dv-groupview .dv-tabs-and-actions-container.dv-groupview-header-vertical {
  padding: calc(var(--dv-border-radius) / 2) 0;
}
.dockview-theme-light-spaced .dv-groupview .dv-content-container {
  background-color: var(--dv-tabs-and-actions-container-background-color);
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-light-spaced .dv-groupview.dv-groupview-header-bottom > .dv-tabs-and-actions-container {
  border-radius: 0 0 var(--dv-border-radius) var(--dv-border-radius);
}
.dockview-theme-light-spaced .dv-groupview.dv-groupview-header-bottom > .dv-content-container {
  border-radius: var(--dv-border-radius) var(--dv-border-radius) 0 0;
}
.dockview-theme-light-spaced .dv-groupview.dv-groupview-header-left > .dv-tabs-and-actions-container {
  border-radius: var(--dv-border-radius) 0 0 var(--dv-border-radius);
}
.dockview-theme-light-spaced .dv-groupview.dv-groupview-header-left > .dv-content-container {
  border-radius: 0 var(--dv-border-radius) var(--dv-border-radius) 0;
}
.dockview-theme-light-spaced .dv-groupview.dv-groupview-header-right > .dv-tabs-and-actions-container {
  border-radius: 0 var(--dv-border-radius) var(--dv-border-radius) 0;
}
.dockview-theme-light-spaced .dv-groupview.dv-groupview-header-right > .dv-content-container {
  border-radius: var(--dv-border-radius) 0 0 var(--dv-border-radius);
}
.dockview-theme-light-spaced .dv-groupview.dv-edge-tool-window .dv-edge-peek-header {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-light-spaced .dv-groupview.dv-edge-tool-window .dv-content-container {
  border-radius: 0;
}
.dockview-theme-light-spaced .dv-groupview.dv-edge-tool-window .dv-tabs-and-actions-container {
  border-top-left-radius: 0;
  border-top-right-radius: 0;
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-light-spaced .dv-edge-peek {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-light-spaced .dv-edge-peek-clip {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-theme-light-spaced .dv-edge-peek-header {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-theme-light-spaced {
  color-scheme: light;
  --dv-drag-over-background-color: '';
  --dv-group-view-background-color: #f6f5f9;
  --dv-tabs-and-actions-container-background-color: white;
  --dv-activegroup-visiblepanel-tab-background-color: #ededf0;
  --dv-activegroup-hiddenpanel-tab-background-color: #f9f9fa;
  --dv-inactivegroup-visiblepanel-tab-background-color: #ededf0;
  --dv-inactivegroup-hiddenpanel-tab-background-color: #f9f9fa;
  --dv-tab-divider-color: transparent;
  --dv-activegroup-visiblepanel-tab-color: rgb(104, 107, 130);
  --dv-activegroup-hiddenpanel-tab-color: rgb(148, 151, 169);
  --dv-inactivegroup-visiblepanel-tab-color: rgb(104, 107, 130);
  --dv-inactivegroup-hiddenpanel-tab-color: rgb(148, 151, 169);
  --dv-separator-border: transparent;
  --dv-paneview-header-border-color: rgb(51, 51, 51);
  --dv-active-sash-color: rgb(91, 30, 207);
  --dv-floating-box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.08);
  --dv-floating-border: 1px solid rgba(0, 0, 0, 0.1);
  --dv-scrollbar-background-color: rgba(0, 0, 0, 0.25);
  --dv-floating-group-border: 2px solid rgba(255, 255, 255, 0.1);
}

.dockview-spaced {
  --dv-spacing-padding: 10px;
  --dv-tab-font-size: 12px;
  --dv-border-radius: 12px;
  --dv-tab-margin-block: 0.5rem;
  --dv-tab-margin-inline: 0.25rem;
  --dv-tab-margin: var(--dv-tab-margin-block) var(--dv-tab-margin-inline);
  --dv-tabs-and-actions-container-height: 44px;
  --dv-tab-border-radius: 8px;
  --dv-sash-border-radius: 4px;
  --dv-dropdown-border-radius: 8px;
  --dv-tab-close-icon-size: 8px;
  --dv-floating-group-border: 2px solid var(--dv-group-view-background-color);
  --dv-floating-titlebar-background-color: var(
      --dv-group-view-background-color
  );
  --dv-floating-titlebar-border-bottom: none;
  box-sizing: border-box;
  padding: var(--dv-spacing-padding);
  background-color: var(--dv-group-view-background-color);
}
.dockview-spaced .dv-dockview {
  padding: 0;
}
.dockview-spaced .dv-resize-container:has(> .dv-groupview) {
  border-radius: 8px;
}
.dockview-spaced .dv-sash {
  border-radius: var(--dv-sash-border-radius);
}
.dockview-spaced .dv-drop-target-anchor {
  border-radius: calc(var(--dv-border-radius) / 4);
}
.dockview-spaced .dv-drop-target-anchor.dv-drop-target-content {
  border-radius: var(--dv-border-radius);
}
.dockview-spaced .dv-resize-container {
  border-radius: var(--dv-border-radius) !important;
  border: none;
}
.dockview-spaced .dv-resize-container .dv-groupview {
  border: var(--dv-floating-group-border);
}
.dockview-spaced .dv-resize-container > .dv-grid-view {
  box-sizing: border-box;
  padding: var(--dv-spacing-padding);
}
.dockview-spaced .dv-resize-container-with-titlebar > .dv-grid-view {
  padding-top: 0;
}
.dockview-spaced .dv-resize-container-with-titlebar > .dv-floating-titlebar {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-spaced .dv-tabs-overflow-container,
.dockview-spaced .dv-tabs-overflow-dropdown-default {
  border-radius: var(--dv-dropdown-border-radius);
  height: unset !important;
}
.dockview-spaced .dv-render-overlay {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-spaced .dv-tab {
  border-radius: var(--dv-tab-border-radius);
}
.dockview-spaced .dv-tab .dv-svg {
  height: var(--dv-tab-close-icon-size);
  width: var(--dv-tab-close-icon-size);
}
.dockview-spaced .dv-tabs-container--wrap:not(.dv-tabs-container-vertical) .dv-tab {
  height: calc(var(--dv-tabs-and-actions-container-height) - 2 * var(--dv-tab-margin-block));
}
.dockview-spaced .dv-tabs-container-vertical .dv-tab {
  margin: var(--dv-tab-margin-inline) var(--dv-tab-margin-block);
}
.dockview-spaced .dv-tabs-container--wrap.dv-tabs-container-vertical .dv-tab {
  width: calc(var(--dv-tabs-and-actions-container-height) - 2 * var(--dv-tab-margin-block));
}
.dockview-spaced .dv-groupview {
  border-radius: var(--dv-border-radius);
}
.dockview-spaced .dv-groupview .dv-tabs-and-actions-container {
  padding: 0px calc(var(--dv-border-radius) / 2);
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-spaced .dv-groupview .dv-tabs-and-actions-container.dv-groupview-header-vertical {
  padding: calc(var(--dv-border-radius) / 2) 0;
}
.dockview-spaced .dv-groupview .dv-content-container {
  background-color: var(--dv-tabs-and-actions-container-background-color);
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-spaced .dv-groupview.dv-groupview-header-bottom > .dv-tabs-and-actions-container {
  border-radius: 0 0 var(--dv-border-radius) var(--dv-border-radius);
}
.dockview-spaced .dv-groupview.dv-groupview-header-bottom > .dv-content-container {
  border-radius: var(--dv-border-radius) var(--dv-border-radius) 0 0;
}
.dockview-spaced .dv-groupview.dv-groupview-header-left > .dv-tabs-and-actions-container {
  border-radius: var(--dv-border-radius) 0 0 var(--dv-border-radius);
}
.dockview-spaced .dv-groupview.dv-groupview-header-left > .dv-content-container {
  border-radius: 0 var(--dv-border-radius) var(--dv-border-radius) 0;
}
.dockview-spaced .dv-groupview.dv-groupview-header-right > .dv-tabs-and-actions-container {
  border-radius: 0 var(--dv-border-radius) var(--dv-border-radius) 0;
}
.dockview-spaced .dv-groupview.dv-groupview-header-right > .dv-content-container {
  border-radius: var(--dv-border-radius) 0 0 var(--dv-border-radius);
}
.dockview-spaced .dv-groupview.dv-edge-tool-window .dv-edge-peek-header {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}
.dockview-spaced .dv-groupview.dv-edge-tool-window .dv-content-container {
  border-radius: 0;
}
.dockview-spaced .dv-groupview.dv-edge-tool-window .dv-tabs-and-actions-container {
  border-top-left-radius: 0;
  border-top-right-radius: 0;
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-spaced .dv-edge-peek {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-spaced .dv-edge-peek-clip {
  border-bottom-left-radius: var(--dv-border-radius);
  border-bottom-right-radius: var(--dv-border-radius);
}
.dockview-spaced .dv-edge-peek-header {
  border-top-left-radius: var(--dv-border-radius);
  border-top-right-radius: var(--dv-border-radius);
}

.dv-context-menu {
  min-width: 160px;
  overflow: hidden;
  background: var(--dv-context-menu-background-color, var(--dv-activegroup-hiddenpanel-tab-background-color));
  color: var(--dv-context-menu-color, var(--dv-activegroup-hiddenpanel-tab-color));
  border: 1px solid var(--dv-tab-divider-color);
  border-radius: var(--dv-border-radius);
  box-shadow: var(--dv-floating-box-shadow);
  padding: 4px 0;
}

.dv-context-menu-item {
  height: 25px;
  padding: 0 12px;
  display: flex;
  align-items: center;
  cursor: pointer;
  font-size: var(--dv-tabs-and-actions-container-font-size);
  white-space: nowrap;
  user-select: none;
}
.dv-context-menu-item:hover {
  background: var(--dv-icon-hover-background-color);
}
.dv-context-menu-item.dv-context-menu-item--disabled {
  opacity: 0.4;
  cursor: default;
  pointer-events: none;
}

.dv-context-menu-separator {
  height: 1px;
  background: var(--dv-tab-divider-color);
  margin: 4px 0;
}

.dv-context-menu-rename {
  padding: 8px 12px 4px;
}

.dv-context-menu-rename-input {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border: 1px solid var(--dv-tab-divider-color);
  border-radius: var(--dv-border-radius);
  background: inherit;
  color: var(--dv-activegroup-visiblepanel-tab-color);
  font-size: var(--dv-tabs-and-actions-container-font-size);
  outline: none;
}
.dv-context-menu-rename-input:focus {
  border-color: var(--dv-activegroup-visiblepanel-tab-color);
}
.dv-context-menu-rename-input::placeholder {
  color: var(--dv-activegroup-hiddenpanel-tab-color);
}

.dv-context-menu-color-picker {
  display: flex;
  flex-direction: row;
  gap: 6px;
  padding: 8px 12px;
  align-items: center;
}

.dv-context-menu-color-swatch {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  cursor: pointer;
  border: 2px solid transparent;
  flex-shrink: 0;
  background-color: var(--dv-tab-group-color);
}
.dv-context-menu-color-swatch:hover {
  opacity: 0.85;
}
.dv-context-menu-color-swatch.dv-context-menu-color-swatch--selected {
  outline: 2px solid var(--dv-tab-divider-color);
  outline-offset: 2px;
}

.dv-tab-group-indicator-none .dv-groupview-header-bottom .dv-tab-group-underline {
  top: auto;
  bottom: 0;
}

.dv-groupview.dv-groupview-header-bottom.dv-active-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab::after, .dv-groupview.dv-groupview-header-bottom.dv-inactive-group > .dv-tabs-and-actions-container .dv-tabs-container > .dv-tab.dv-active-tab::after {
  top: 0px;
  bottom: auto;
}`,document.head.appendChild(e)}var xe,ci=class{constructor(){}},j=class extends ci{constructor(e,t,i,n){super(),this.viewId=e,this.groupId=t,this.panelId=i,this.tabGroupId=n}},Se=class extends ci{constructor(e,t){super(),this.viewId=e,this.paneId=t}},ve=class Yn{constructor(){}static getInstance(){return Yn.INSTANCE}hasData(t){return t&&t===this.proto}clearData(t){this.hasData(t)&&(this.proto=void 0,this.data=void 0)}getData(t){if(this.hasData(t))return this.data}setData(t,i){i&&(this.data=t,this.proto=i)}};xe=ve,ve.INSTANCE=new xe;function N(){let e=ve.getInstance();if(e.hasData(j.prototype))return e.getData(j.prototype)[0]}function Ce(){let e=ve.getInstance();if(e.hasData(Se.prototype))return e.getData(Se.prototype)[0]}let O;(function(e){e.NONE={dispose:()=>{}};function t(i){return{dispose:()=>{i()}}}e.from=t})(O||(O={}));var P=class{get isDisposed(){return this._isDisposed}constructor(...e){this._isDisposed=!1,this._disposables=new Set(e)}addDisposables(...e){e.forEach(t=>this._disposables.add(t))}removeDisposable(e){this._disposables.delete(e)}dispose(){this._isDisposed||(this._isDisposed=!0,this._disposables.forEach(e=>e.dispose()),this._disposables.clear())}},B=class{constructor(){this._disposable=O.NONE}get value(){return this._disposable===O.NONE?void 0:this._disposable}set value(e){this._disposable&&this._disposable.dispose(),this._disposable=e}dispose(){this._disposable&&(this._disposable.dispose(),this._disposable=O.NONE)}};let q;(function(e){e.map=(t,i)=>n=>t(o=>n(i(o))),e.any=(...t)=>i=>{let n=t.map(o=>o(i));return{dispose:()=>{n.forEach(o=>{o.dispose()})}}}})(q||(q={}));var _t=class{constructor(){this._defaultPrevented=!1}get defaultPrevented(){return this._defaultPrevented}preventDefault(){this._defaultPrevented=!0}},vi=class{constructor(){this._isAccepted=!1}get isAccepted(){return this._isAccepted}accept(){this._isAccepted=!0}},Kn=class{constructor(){this.events=new Map}get size(){return this.events.size}add(e,t){this.events.set(e,t)}delete(e){this.events.delete(e)}clear(){this.events.clear()}},pi=class Jn{static create(){var t;return new Jn((t=new Error("listener stacktrace").stack)!==null&&t!==void 0?t:"")}constructor(t){this.value=t}print(){console.warn("dockview: stacktrace",this.value)}},qn=class{constructor(e,t){this.callback=e,this.stacktrace=t}},m=class ce{static setLeakageMonitorEnabled(t){t!==ce.ENABLE_TRACKING&&ce.MEMORY_LEAK_WATCHER.clear(),ce.ENABLE_TRACKING=t}get value(){return this._last}constructor(t){this.options=t,this._listeners=[],this._disposed=!1}get event(){return this._event||(this._event=t=>{var i;!((i=this.options)===null||i===void 0)&&i.replay&&this._last!==void 0&&t(this._last);let n=new qn(t,ce.ENABLE_TRACKING?pi.create():void 0);return this._listeners.push(n),{dispose:()=>{let o=this._listeners.indexOf(n);o>-1?this._listeners.splice(o,1):ce.ENABLE_TRACKING}}},ce.ENABLE_TRACKING&&ce.MEMORY_LEAK_WATCHER.add(this._event,pi.create())),this._event}fire(t){var i;if(this._pauseTokens!==void 0&&this._pauseTokens.size>0)return;!((i=this.options)===null||i===void 0)&&i.replay&&(this._last=t);let n=this._listeners,o=n.length;if(o!==0){if(o===1){n[0].callback(t);return}for(let r of n.slice())r.callback(t)}}pause(){var t;let i={};return(t=this._pauseTokens)!==null&&t!==void 0||(this._pauseTokens=new Set),this._pauseTokens.add(i),O.from(()=>{var n;return(n=this._pauseTokens)===null||n===void 0?void 0:n.delete(i)})}dispose(){this._disposed||(this._disposed=!0,this._listeners.length>0&&(ce.ENABLE_TRACKING?queueMicrotask(()=>{for(let i of this._listeners){var t;console.warn("dockview: stacktrace",(t=i.stacktrace)===null||t===void 0?void 0:t.print())}this._listeners=[]}):this._listeners=[]),ce.ENABLE_TRACKING&&this._event&&ce.MEMORY_LEAK_WATCHER.delete(this._event))}};m.ENABLE_TRACKING=!1,m.MEMORY_LEAK_WATCHER=new Kn;function z(e,t,i,n){return e.addEventListener(t,i,n),{dispose:()=>{e.removeEventListener(t,i,n)}}}var ui=class{constructor(){this._onFired=new m,this._currentFireCount=0,this._pending=new Set,this._queued=!1,this.onEvent=e=>{let t=this._currentFireCount;return this._onFired.event(i=>{this._currentFireCount>t&&e(i)})}}fire(e){this._currentFireCount++,this._pending.add(e),!this._queued&&(this._queued=!0,queueMicrotask(()=>{this._queued=!1;let t=this._pending;this._pending=new Set,this._onFired.fire(t)}))}dispose(){this._onFired.dispose()}},jn=class extends P{constructor(e){super(),this._onDidChange=new m,this.onDidChange=this._onDidChange.event,this._value=null,this.addDisposables(this._onDidChange,_e(e,t=>{let i=t.target.scrollWidth>t.target.clientWidth,n=t.target.scrollHeight>t.target.clientHeight;this._value={hasScrollX:i,hasScrollY:n},this._onDidChange.fire(this._value)}))}};function ke(e){e.getBoundingClientRect()}function _e(e,t){let i=new Set,n=new ResizeObserver(o=>{let r=!1,s;s=requestAnimationFrame(()=>{r=!0,s!==void 0&&i.delete(s);let a=o[0];t(a)}),r||i.add(s)});return n.observe(e),{dispose:()=>{n.unobserve(e),n.disconnect();for(let o of i)cancelAnimationFrame(o);i.clear()}}}let re=(e,...t)=>{for(let i of t)e.classList.contains(i)&&e.classList.remove(i)},se=(e,...t)=>{for(let i of t)e.classList.contains(i)||e.classList.add(i)},x=(e,t,i)=>{let n=e.classList.contains(t);i&&!n&&e.classList.add(t),!i&&n&&e.classList.remove(t)};function wt(e,t){for(;e;){if(e===t)return!0;e=e.parentNode}return!1}function gi(e){return new Qn(e)}var Qn=class extends P{constructor(e){super(),this._onDidFocus=new m,this.onDidFocus=this._onDidFocus.event,this._onDidBlur=new m,this.onDidBlur=this._onDidBlur.event,this.addDisposables(this._onDidFocus,this._onDidBlur);let t=wt(Ue(e),e),i=!1,n=()=>{i=!1,t||(t=!0,this._onDidFocus.fire())},o=()=>{t&&(i=!0,globalThis.setTimeout(()=>{i&&(i=!1,t=!1,this._onDidBlur.fire())},0))};this._refreshStateHandler=()=>{wt(Ue(e),e)!==t&&(t?o():n())},this.addDisposables(z(e,"focus",n,!0)),this.addDisposables(z(e,"blur",o,!0))}refreshState(){this._refreshStateHandler()}};let mi="dv-quasiPreventDefault";function bi(e){e[mi]=!0}function fi(e){return e[mi]}function Dt(e,t){var i,n;let o=(i=(n=e.composedPath)===null||n===void 0?void 0:n.call(e))!==null&&i!==void 0?i:[];if(o.length>0)return t.some(s=>o.includes(s));let r=e.target;return r instanceof Node&&t.some(s=>s.contains(r))}function eo(e){let t=[],i=e.getRootNode();for(;Ge(i);)t.push(i),i=i.host.getRootNode();return t}function to(e,t){let i=t?.getRootNode(),n=e,o=n.getRootNode();for(;o!==i&&Ge(o);)n=o.host,o=n.getRootNode();return n}function _i(e,t,i={}){let n=Array.from(t),{nonce:o}=i,r=typeof o=="function"?o(e):o;for(let s of n){if(s.href){let l=e.createElement("link");l.href=s.href,l.type=s.type,l.rel="stylesheet",r&&l.setAttribute("nonce",r),e.head.appendChild(l);continue}let a=[];try{s.cssRules&&(a=Array.from(s.cssRules).map(l=>l.cssText))}catch(l){console.warn("dockview: failed to access stylesheet rules due to security restrictions",l)}let d=e.createDocumentFragment();for(let l of a){let h=e.createElement("style");r&&h.setAttribute("nonce",r),h.appendChild(e.createTextNode(l)),d.appendChild(h)}e.head.appendChild(d)}}function yt(e){let{left:t,top:i,width:n,height:o}=e.getBoundingClientRect();return{left:t+window.scrollX,top:i+window.scrollY,width:n,height:o}}function He(e){let t=e;for(;t?.parentNode;){if(t.parentNode===document)return!0;t.parentNode instanceof DocumentFragment?t=t.parentNode.host:t=t.parentNode}return!1}function Ge(e){return!!e&&e.nodeType===Node.DOCUMENT_FRAGMENT_NODE&&"host"in e&&!!e.host}function Fe(e){var t;let i=e.getRootNode();return i!==e&&typeof i.elementsFromPoint=="function"?i:(t=e.ownerDocument)!==null&&t!==void 0?t:document}function io(e){var t,i;let n=e.target;if(!n)return null;let o=n;return o.nodeType===Node.DOCUMENT_NODE?n:(t=(i=o.ownerDocument)!==null&&i!==void 0?i:n.document)!==null&&t!==void 0?t:null}function no(e,t){e.dataset.testid=t}function oo(e,t){let i=[];function n(o){if(o.nodeType===Node.ELEMENT_NODE){e.includes(o.tagName)&&i.push(o),o.shadowRoot&&n(o.shadowRoot);for(let r of o.children)n(r)}}return n(t instanceof Document?t.documentElement:t),i}function Me(e=document){let t=oo(["IFRAME","WEBVIEW"],e),i=new WeakMap;for(let n of t)i.set(n,n.style.pointerEvents),n.style.pointerEvents="none";return{release:()=>{for(let o of t){var n;o.style.pointerEvents=(n=i.get(o))!==null&&n!==void 0?n:"auto"}t.splice(0,t.length)}}}function wi(e=document){let t=e instanceof Document?e:e.ownerDocument,i=t?.documentElement;if(!t||!i)return{release:()=>{}};let n=["user-select","-webkit-user-select"],o=n.map(s=>[s,i.style.getPropertyValue(s)]);for(let s of n)i.style.setProperty(s,"none");let r=s=>s.preventDefault();return t.addEventListener("selectstart",r),{release:()=>{t.removeEventListener("selectstart",r);for(let[s,a]of o)a?i.style.setProperty(s,a):i.style.removeProperty(s)}}}function ro(e){function t(o){let r=[];for(let s=0;s<o.classList.length;s++)r.push(o.classList.item(s));return r}let i,n=e;for(;n!==null&&(i=t(n).find(o=>o.startsWith("dockview-theme-")),typeof i!="string");){if(n.parentElement===null){let o=n.getRootNode();n=Ge(o)?o.host:null;continue}n=n.parentElement}return i}var Be=class{constructor(e){this.element=e,this._classNames=[]}setClassNames(e){for(let t of this._classNames)x(this.element,t,!1);this._classNames=e.split(" ").filter(t=>t.trim().length>0);for(let t of this._classNames)x(this.element,t,!0)}};let Di=100;function xt(e,t){let i=yt(e),n=yt(t);return!(i.left<n.left||i.left+i.width>n.left+n.width||i.top<n.top||i.top+i.height>n.top+n.height)}function so(e){let t=new m,i=e.screenX,n=e.screenY,o,r=0,s=!1,a=()=>{if(s||e.closed)return;let l=e.screenX,h=e.screenY;(l!==i||h!==n)&&(clearTimeout(o),o=setTimeout(()=>{t.fire()},Di),i=l,n=h),r=requestAnimationFrame(a)};a();let d=t.dispose.bind(t);return t.dispose=()=>{s||(s=!0,cancelAnimationFrame(r),clearTimeout(o)),d()},t}function ao(e,t){let i;return new P(z(e,"resize",()=>{clearTimeout(i),i=setTimeout(()=>{t()},Di)}),O.from(()=>clearTimeout(i)))}function lo(e,t,i){var n;let o=(n=i?.buffer)!==null&&n!==void 0?n:10,r=e.getBoundingClientRect(),s=t.getBoundingClientRect(),a=0,d=0,l=r.left-s.left,h=r.top-s.top,c=r.bottom-s.bottom,v=r.right-s.right;l<o?a=o-l:v>o&&(a=-o-v),h<o?d=o-h:c>o&&(d=-c-o),(a!==0||d!==0)&&(e.style.transform=`translate(${a}px, ${d}px)`)}function St(e){let t=e;for(;t&&(t.style.zIndex==="auto"||t.style.zIndex==="");)t=t.parentElement;return t}function ho(e=document){var t,i;let n=(t=e.defaultView)===null||t===void 0||(i=t.matchMedia)===null||i===void 0?void 0:i.call(t,"(prefers-reduced-motion: reduce)");return!!n?.matches}function co(e){let t=e.ownerDocument.defaultView;if(!t)return"";let i=e;for(;i;){let n=t.getComputedStyle(i).backgroundColor;if(n&&n!=="transparent"&&!/,\s*0\)\s*$/.test(n))return n;i=i.parentElement}return""}function Ue(e){var t;let i=e.getRootNode(),n=i.nodeType===Node.DOCUMENT_NODE?i:e.ownerDocument;return n&&typeof n.hasFocus=="function"&&!n.hasFocus()?null:(t=i.activeElement)!==null&&t!==void 0?t:null}function yi(e){var t;let i=e.getRootNode();return Ge(i)?i:((t=e.ownerDocument)!==null&&t!==void 0?t:document).body}function xi(e,t,i,n,o,r,s){try{var a=e[r](s),d=a.value}catch(l){i(l);return}a.done?t(d):Promise.resolve(d).then(n,o)}function Si(e){return function(){var t=this,i=arguments;return new Promise(function(n,o){var r=e.apply(t,i);function s(d){xi(r,n,o,s,a,"next",d)}function a(d){xi(r,n,o,s,a,"throw",d)}s(void 0)})}}function vo(e){let t=Ct(e);if(t)throw t}let po=new Set(["javascript:","data:","blob:","vbscript:","file:"]),uo=250;function Ct(e,t=globalThis.location){let i;try{i=new URL(e,t.href)}catch{return new Error(`dockview: invalid popout URL: ${e}`)}if(po.has(i.protocol))return new Error(`dockview: popout URL must not use the "${i.protocol}" protocol, which would run in the opener's context; got: ${e}`);if(!(i.protocol===t.protocol&&i.host===t.host))return new Error(`dockview: popout URL must be same-origin with the page (${t.protocol}//${t.host}); got: ${e}`)}var go=class extends P{get window(){var e,t;return(e=(t=this._window)===null||t===void 0?void 0:t.value)!==null&&e!==void 0?e:null}get failure(){return this._failure}constructor(e,t,i){super(),this.target=e,this.className=t,this.options=i,this._onWillClose=new m,this.onWillClose=this._onWillClose.event,this._onDidClose=new m,this.onDidClose=this._onDidClose.event,this._window=null,this.addDisposables(this._onWillClose,this._onDidClose)}dispose(){this.close(),super.dispose()}dimensions(){if(!this._window)return null;let e=this._window.value.screenX;return{top:this._window.value.screenY,left:e,width:this._window.value.innerWidth,height:this._window.value.innerHeight}}close(){var e,t;let i=this._window;i&&(this._window=null,this._onWillClose.fire(),(e=(t=this.options).onWillClose)===null||e===void 0||e.call(t,{id:this.target,window:i.value}),i.disposable.dispose(),this._onDidClose.fire())}open(){var e=this;return Si(function*(){var t,i;if(e._window)throw new Error("instance of popout window is already open");let n=`${e.options.url}`;vo(n);let o=Object.entries({top:e.options.top,left:e.options.left,width:e.options.width,height:e.options.height}).map(([d,l])=>`${d}=${l}`).join(","),r=window.open(n,e.target,o);if(!r)return e._failure={reason:"blocked"},null;let s=new P;e._window={value:r,disposable:s},s.addDisposables(O.from(()=>{r.close()}),e.watchForClose(r),z(globalThis.window,"beforeunload",()=>{e.close()}));let a=e.createPopoutWindowContainer();return e.className&&a.classList.add(e.className),(t=(i=e.options).onDidOpen)===null||t===void 0||t.call(i,{id:e.target,window:r}),new Promise(d=>{let l=h=>{e._failure={reason:"unscriptable",error:h instanceof Error?h:new Error(String(h))},e.close(),d(null)};try{r.addEventListener("unload",()=>{})}catch(h){l(h);return}s.addDisposables(e.onWillClose(()=>{var h;(h=e._failure)!==null&&h!==void 0||(e._failure={reason:"closed"}),d(null)})),r.addEventListener("load",()=>{try{var h,c,v;let u=r.document;u.title=document.title,u.body.appendChild(a),_i(u,[...Array.from(globalThis.document.styleSheets),...(h=globalThis.document.adoptedStyleSheets)!==null&&h!==void 0?h:[]],{nonce:e.options.nonce});let b=[];for(let _=(c=(v=e.options).styleRoot)===null||c===void 0?void 0:c.call(v);Ge(_);_=_.host.getRootNode()){var p,g;b.push(...Array.from((p=_.styleSheets)!==null&&p!==void 0?p:[]),...(g=_.adoptedStyleSheets)!==null&&g!==void 0?g:[])}b.length>0&&_i(u,b,{nonce:e.options.nonce}),z(r,"beforeunload",()=>{e.close()}),d(a)}catch(u){l(u)}})})})()}watchForClose(e){if(typeof e.closed!="boolean")return O.NONE;let t=setInterval(()=>{e.closed&&this.close()},uo);return O.from(()=>{clearInterval(t)})}createPopoutWindowContainer(){let e=document.createElement("div");return e.classList.add("dv-popout-window"),e.id="dv-popout-window",e.style.position="absolute",e.style.width="100%",e.style.height="100%",e.style.top="0px",e.style.left="0px",e}};function ae(e){if(e.length===0)throw new Error("Invalid tail call");return[e.slice(0,e.length-1),e[e.length-1]]}function kt(e,t){if(e.length!==t.length)return!1;for(let i=0;i<e.length;i++)if(e[i]!==t[i])return!1;return!0}function Gt(e,t){let i=e.indexOf(t);i>-1&&(e.splice(i,1),e.unshift(t))}function Ye(e,t){let i=e.indexOf(t);i>-1&&(e.splice(i,1),e.push(t))}function mo(e,t){for(let i=0;i<e.length;i++){let n=e[i];if(t(n))return i}return-1}function Ci(e,t){let i=e.indexOf(t);return i>-1?(e.splice(i,1),!0):!1}function bo(e,t){let i=[],n=new Array(e.length).fill(-1);e.forEach((r,s)=>{let a=t(r),d=0,l=i.length;for(;d<l;){let h=d+l>>1;t(e[i[h]])<a?d=h+1:l=h}n[s]=d>0?i[d-1]:-1,i[d]=s});let o=new Set;for(let r=i.length>0?i[i.length-1]:-1;r!==-1;r=n[r])o.add(e[r]);return o}let F=(e,t,i)=>t>i?t:Math.min(i,Math.max(e,t)),Pt=()=>{let e=1;return{next:()=>(e++).toString()}},de=(e,t)=>{let i=[];if(typeof t!="number"&&(t=e,e=0),e<=t)for(let n=e;n<t;n++)i.push(n);else for(let n=e;n>t;n--)i.push(n);return i};var fo=class{set size(e){this._size=e}setContainerGeometry(e,t){this._appliedStyles[e]!==t&&(this._appliedStyles[e]=t,this.container.style[e]=t)}get size(){return this._size}get cachedVisibleSize(){return this._cachedVisibleSize}get visible(){return this._cachedVisibleSize===void 0}get minimumSize(){return this.visible?this.view.minimumSize:0}get viewMinimumSize(){return this.view.minimumSize}get maximumSize(){return this.visible?this.view.maximumSize:0}get viewMaximumSize(){return this.view.maximumSize}get priority(){return this.view.priority}get snap(){return!!this.view.snap}set enabled(e){this.container.style.pointerEvents=e?"":"none"}constructor(e,t,i,n){this.container=e,this.view=t,this.disposable=n,this._cachedVisibleSize=void 0,this._appliedStyles={},typeof i=="number"?(this._size=i,this._cachedVisibleSize=void 0,e.classList.add("visible")):(this._size=0,this._cachedVisibleSize=i.cachedVisibleSize)}setVisible(e,t){if(e!==this.visible){if(e){var i;let n=(i=this._cachedVisibleSize)!==null&&i!==void 0?i:0;this._cachedVisibleSize=void 0,this.size=F(n,this.viewMinimumSize,this.viewMaximumSize)}else this._cachedVisibleSize=typeof t=="number"?t:this.size,this.size=0;this.container.classList.toggle("visible",e),this.view.setVisible&&this.view.setVisible(e)}}scale(e){if(this._cachedVisibleSize!==void 0){this._cachedVisibleSize=Math.round(this._cachedVisibleSize*e);return}this.size=F(Math.round(this.size*e),this.minimumSize,this.maximumSize)}dispose(){return this.disposable.dispose(),this.view}};let _o=(function(e){return e.HORIZONTAL="HORIZONTAL",e.VERTICAL="VERTICAL",e})({}),wo=(function(e){return e[e.MAXIMUM=0]="MAXIMUM",e[e.MINIMUM=1]="MINIMUM",e[e.DISABLED=2]="DISABLED",e[e.ENABLED=3]="ENABLED",e})({}),Do=(function(e){return e.Low="low",e.High="high",e.Normal="normal",e})({});function ki(e,t,i){e.appliedLeft!==t&&(e.appliedLeft=t,e.container.style.left=t),e.appliedTop!==i&&(e.appliedTop=i,e.container.style.top=i)}let Y;(function(e){e.Distribute={type:"distribute"};function t(n){return{type:"split",index:n}}e.Split=t;function i(n){return{type:"invisible",cachedVisibleSize:n}}e.Invisible=i})(Y||(Y={}));var me=class{get contentSize(){return this._contentSize}get size(){return this._size}set size(e){this._size=e}get orthogonalSize(){return this._orthogonalSize}set orthogonalSize(e){this._orthogonalSize=e}get length(){return this.viewItems.length}get proportions(){return this._proportions?[...this._proportions]:void 0}get proportionalLayout(){return this._proportionalLayout}set proportionalLayout(e){this._proportionalLayout!==e&&(this._proportionalLayout=e,e?this.saveProportions():this._proportions=void 0)}get orientation(){return this._orientation}set orientation(e){if(this._orientation===e)return;this._orientation=e;let t=this.size;this.size=this.orthogonalSize,this.orthogonalSize=t,this.rescaleViews(this.size),re(this.element,"dv-horizontal","dv-vertical"),this.element.classList.add(this.orientation=="HORIZONTAL"?"dv-horizontal":"dv-vertical")}get minimumSize(){return this.viewItems.reduce((e,t)=>e+t.minimumSize,0)}get maximumSize(){return this.length===0?Number.POSITIVE_INFINITY:this.viewItems.reduce((e,t)=>e+t.maximumSize,0)}get startSnappingEnabled(){return this._startSnappingEnabled}set startSnappingEnabled(e){this._startSnappingEnabled!==e&&(this._startSnappingEnabled=e,this.updateSashEnablement())}get endSnappingEnabled(){return this._endSnappingEnabled}set endSnappingEnabled(e){this._endSnappingEnabled!==e&&(this._endSnappingEnabled=e,this.updateSashEnablement())}get disabled(){return this._disabled}set disabled(e){this._disabled=e,x(this.element,"dv-splitview-disabled",e)}get margin(){return this._margin}get marginShare(){let e=0;for(let t of this.viewItems)t.visible&&e++;return this.marginShareFor(e)}set margin(e){this._margin=e,x(this.element,"dv-splitview-has-margin",e!==0)}constructor(e,t){var i,n;this.container=e,this.viewItems=[],this.sashes=[],this._size=0,this._orthogonalSize=0,this._contentSize=0,this._proportions=void 0,this._startSnappingEnabled=!0,this._endSnappingEnabled=!0,this._disabled=!1,this._margin=0,this._onDidSashEnd=new m,this.onDidSashEnd=this._onDidSashEnd.event,this._onDidAddView=new m,this.onDidAddView=this._onDidAddView.event,this._onDidRemoveView=new m,this.onDidRemoveView=this._onDidRemoveView.event,this.resize=(o,r,s=this.viewItems.map(p=>p.size),a,d,l=Number.NEGATIVE_INFINITY,h=Number.POSITIVE_INFINITY,c,v)=>{if(o<0||o>this.viewItems.length)return 0;let p=de(o,-1),g=de(o+1,this.viewItems.length);if(d)for(let T of d)Gt(p,T),Gt(g,T);if(a)for(let T of a)Ye(p,T),Ye(g,T);let u=p.reduce((T,A)=>T+this.viewItems[A].minimumSize-s[A],0),b=p.reduce((T,A)=>T+this.viewItems[A].maximumSize-s[A],0),_=g.length===0?Number.POSITIVE_INFINITY:g.reduce((T,A)=>T+s[A]-this.viewItems[A].minimumSize,0),w=g.length===0?Number.NEGATIVE_INFINITY:g.reduce((T,A)=>T+s[A]-this.viewItems[A].maximumSize,0),f=Math.max(u,w),G=Math.min(_,b),k=!1;if(c){let T=this.viewItems[c.index],A=r>=c.limitDelta;k=A!==T.visible,T.setVisible(A,c.size)}if(!k&&v){let T=this.viewItems[v.index],A=r<v.limitDelta;k=A!==T.visible,T.setVisible(A,v.size)}if(k)return this.resize(o,r,s,a,d,l,h);let I=F(r,f,G),S=0,y=I;for(let T of p){let A=this.viewItems[T],V=s[T],M=F(V+y,A.minimumSize,A.maximumSize),H=M-V;S+=H,y-=H,A.size=M}let E=S;for(let T of g){let A=this.viewItems[T],V=s[T],M=F(V-E,A.minimumSize,A.maximumSize),H=M-V;E+=H,A.size=M}return r},this._orientation=(i=t.orientation)!==null&&i!==void 0?i:"VERTICAL",this.element=this.createContainer(),this.margin=(n=t.margin)!==null&&n!==void 0?n:0,this._proportionalLayout=t.proportionalLayout===void 0?!0:!!t.proportionalLayout,this.viewContainer=this.createViewContainer(),this.sashContainer=this.createSashContainer(),this.element.appendChild(this.sashContainer),this.element.appendChild(this.viewContainer),this.container.appendChild(this.element),this.style(t.styles),t.descriptor&&(this._size=t.descriptor.size,t.descriptor.views.forEach((o,r)=>{let s=o.visible===void 0||o.visible?o.size:{type:"invisible",cachedVisibleSize:o.size},a=o.view;this.addView(a,s,r,!0)}),this._contentSize=this.viewItems.reduce((o,r)=>o+r.size,0),this.saveProportions())}style(e){e?.separatorBorder==="transparent"?(re(this.element,"dv-separator-border"),this.element.style.removeProperty("--dv-separator-border")):(se(this.element,"dv-separator-border"),e?.separatorBorder&&this.element.style.setProperty("--dv-separator-border",e.separatorBorder))}isViewVisible(e){if(e<0||e>=this.viewItems.length)throw new Error("Index out of bounds");return this.viewItems[e].visible}setViewVisible(e,t){if(e<0||e>=this.viewItems.length)throw new Error("Index out of bounds");let i=this.viewItems[e];i.setVisible(t,i.size),this.distributeEmptySpace(e),this.layoutViews(),this.saveProportions()}getViewSize(e){return e<0||e>=this.viewItems.length?-1:this.viewItems[e].size}resizeView(e,t){if(e<0||e>=this.viewItems.length)return;let i=de(this.viewItems.length).filter(s=>s!==e),n=[...i.filter(s=>this.viewItems[s].priority==="low"),e],o=i.filter(s=>this.viewItems[s].priority==="high"),r=this.viewItems[e];t=Math.round(t),t=F(t,r.minimumSize,Math.min(r.maximumSize,this._size)),r.size=t,this.relayout(n,o)}getViews(){return this.viewItems.map(e=>e.view)}onDidChange(e,t){let i=this.viewItems.indexOf(e);if(i<0||i>=this.viewItems.length)return;t=typeof t=="number"?t+(e.visible?this.marginShare:0):e.size,t=F(t,e.minimumSize,e.maximumSize),e.size=t;let n=de(this.viewItems.length).filter(s=>s!==i),o=[...n.filter(s=>this.viewItems[s].priority==="low"),i],r=n.filter(s=>this.viewItems[s].priority==="high");this.relayout([...o,i],r)}addView(e,t=Y.Distribute,i=this.viewItems.length,n){let o=document.createElement("div");o.className="dv-view",o.appendChild(e.element);let r;if(typeof t=="number")r=t;else if(t.type==="split"){let d=this.viewItems[t.index];if(d){let l=Math.floor(d.size/2);r=d.size-l,d.size=l}else r=this.getViewSize(t.index)/2}else t.type==="invisible"?r={cachedVisibleSize:t.cachedVisibleSize}:r=e.minimumSize;let s=e.onDidChange(d=>this.onDidChange(a,d.size)),a=new fo(o,e,r,{dispose:()=>{s.dispose(),o.remove()}});if(i===this.viewItems.length?this.viewContainer.appendChild(o):this.viewContainer.insertBefore(o,this.viewContainer.children.item(i)),this.viewItems.splice(i,0,a),this.viewItems.length>1){let d=document.createElement("div");d.className="dv-sash";let l=c=>{var v;for(let L of this.viewItems)L.enabled=!1;let p=(v=d.ownerDocument)!==null&&v!==void 0?v:document,g=Me(p),u=this._orientation==="HORIZONTAL"?c.clientX:c.clientY,b=mo(this.sashes,L=>L.container===d),_=this.viewItems.map(L=>L.size),w,f,G=de(b,-1),k=de(b+1,this.viewItems.length),I=G.reduce((L,$)=>L+(this.viewItems[$].minimumSize-_[$]),0),S=G.reduce((L,$)=>L+(this.viewItems[$].viewMaximumSize-_[$]),0),y=k.length===0?Number.POSITIVE_INFINITY:k.reduce((L,$)=>L+(_[$]-this.viewItems[$].minimumSize),0),E=k.length===0?Number.NEGATIVE_INFINITY:k.reduce((L,$)=>L+(_[$]-this.viewItems[$].viewMaximumSize),0),T=Math.max(I,E),A=Math.min(y,S),V=this.findFirstSnapIndex(G),M=this.findFirstSnapIndex(k);if(typeof V=="number"){let L=this.viewItems[V],$=Math.floor(L.viewMinimumSize/2);w={index:V,limitDelta:L.visible?T-$:T+$,size:L.size}}if(typeof M=="number"){let L=this.viewItems[M],$=Math.floor(L.viewMinimumSize/2);f={index:M,limitDelta:L.visible?A+$:A-$,size:L.size}}let H=L=>{let $=(this._orientation==="HORIZONTAL"?L.clientX:L.clientY)-u;this.resize(b,$,_,void 0,void 0,T,A,w,f),this.distributeEmptySpace(),this.layoutViews()},W=()=>{for(let L of this.viewItems)L.enabled=!0;g.release(),this.saveProportions(),p.removeEventListener("pointermove",H),p.removeEventListener("pointerup",W),p.removeEventListener("pointercancel",W),p.removeEventListener("contextmenu",W),this._onDidSashEnd.fire(void 0)};p.addEventListener("pointermove",H),p.addEventListener("pointerup",W),p.addEventListener("pointercancel",W),p.addEventListener("contextmenu",W)};d.addEventListener("pointerdown",l);let h={container:d,disposable:()=>{d.removeEventListener("pointerdown",l),d.remove()}};this.sashContainer.appendChild(d),this.sashes.push(h)}n||this.relayout([i]),!n&&typeof t!="number"&&t.type==="distribute"&&this.distributeViewSizes(),this._onDidAddView.fire(e)}distributeViewSizes(){let e=[],t=0;for(let s of this.viewItems)s.maximumSize-s.minimumSize>0&&(e.push(s),t+=s.size);let i=Math.floor(t/e.length);for(let s of e)s.size=F(i,s.minimumSize,s.maximumSize);let n=de(this.viewItems.length),o=n.filter(s=>this.viewItems[s].priority==="low"),r=n.filter(s=>this.viewItems[s].priority==="high");this.relayout(o,r)}removeView(e,t,i=!1){let n=this.viewItems.splice(e,1)[0];if(n.dispose(),this.viewItems.length>=1){let o=Math.max(e-1,0);this.sashes.splice(o,1)[0].disposable()}return i||this.relayout(),t?.type==="distribute"&&this.distributeViewSizes(),this._onDidRemoveView.fire(n.view),n.view}getViewCachedVisibleSize(e){if(e<0||e>=this.viewItems.length)throw new Error("Index out of bounds");return this.viewItems[e].cachedVisibleSize}moveView(e,t){let i=this.getViewCachedVisibleSize(e),n=i===void 0?this.getViewSize(e):Y.Invisible(i),o=this.removeView(e,void 0,!0);this.addView(o,n,t)}layout(e,t){let i=Math.max(this.size,this._contentSize);if(this.size=e,this.orthogonalSize=t,this._proportions||this.saveProportions(),this.proportions){let n=0;for(let o=0;o<this.viewItems.length;o++){let r=this.viewItems[o],s=this.proportions[o];typeof s=="number"?n+=s:e-=r.size}for(let o=0;o<this.viewItems.length;o++){let r=this.viewItems[o],s=this.proportions[o];typeof s=="number"&&n>0&&(r.size=F(Math.round(s*e/n),r.minimumSize,r.maximumSize))}}else{let n=de(this.viewItems.length),o=n.filter(s=>this.viewItems[s].priority==="low"),r=n.filter(s=>this.viewItems[s].priority==="high");this.resize(this.viewItems.length-1,e-i,void 0,o,r)}this.distributeEmptySpace(),this.layoutViews()}relayout(e,t){let i=this.viewItems.reduce((n,o)=>n+o.size,0);this.resize(this.viewItems.length-1,this._size-i,void 0,e,t),this.distributeEmptySpace(),this.layoutViews(),this.saveProportions()}distributeEmptySpace(e){let t=0;for(let r of this.viewItems)t+=r.size;let i=this.size-t;if(i===0)return;let n=de(this.viewItems.length-1,-1),o=!1;for(let r of this.viewItems)if(r.priority==="low"||r.priority==="high"){o=!0;break}if(o){let r=n.filter(a=>this.viewItems[a].priority==="low"),s=n.filter(a=>this.viewItems[a].priority==="high");for(let a of s)Gt(n,a);for(let a of r)Ye(n,a)}typeof e=="number"&&Ye(n,e);for(let r=0;i!==0&&r<n.length;r++){let s=this.viewItems[n[r]],a=F(s.size+i,s.minimumSize,s.maximumSize),d=a-s.size;i-=d,s.size=a}}rescaleViews(e){let t=0;for(let o of this.viewItems)t+=o.size;if(e<=0||t<=0)return;let i=e/t,n=0;for(let o of this.viewItems)o.scale(i),n+=o.size;this._contentSize=n}saveProportions(){if(!this.proportionalLayout)return;let e=0;for(let t of this.viewItems)e+=t.size;e>0&&(this._proportions=this.viewItems.map(t=>t.visible?t.size/e:void 0))}layoutViews(){let e=0,t=0;for(let d of this.viewItems)e+=d.size,d.visible&&t++;if(this._contentSize=e,this.updateSashEnablement(),this.viewItems.length===0)return;let i=Math.max(0,t-1),n=this.marginShareFor(t),o=0,r=[],s=4,a=0;this.viewItems.forEach((d,l)=>{o+=this.viewItems[l].size,r.push(o),a+=d.visible?1:0;let h=d.visible?d.size-n:0,c=Math.max(0,a-1),v=l===0||c===0?0:r[l-1]+c/i*n;if(l<this.viewItems.length-1){let p=d.visible?v+h-s/2+this.margin/2:v,g=this.sashes[l];this._orientation==="HORIZONTAL"&&ki(g,`${p}px`,"0px"),this._orientation==="VERTICAL"&&ki(g,"0px",`${p}px`)}this._orientation==="HORIZONTAL"&&(d.setContainerGeometry("width",`${h}px`),d.setContainerGeometry("left",`${v}px`),d.setContainerGeometry("top",""),d.setContainerGeometry("height","")),this._orientation==="VERTICAL"&&(d.setContainerGeometry("height",`${h}px`),d.setContainerGeometry("top",`${v}px`),d.setContainerGeometry("width",""),d.setContainerGeometry("left","")),d.view.layout(h,this._orthogonalSize)})}marginShareFor(e){let t=Math.max(0,e-1);return this._margin*t/Math.max(1,e)}findFirstSnapIndex(e){for(let t of e){let i=this.viewItems[t];if(i.visible&&i.snap)return t}for(let t of e){let i=this.viewItems[t];if(i.visible&&i.maximumSize-i.minimumSize>0)return;if(!i.visible&&i.snap)return t}}updateSashEnablement(){if(this.sashes.length===0)return;let e=!1,t=this.viewItems.map(a=>e=a.size-a.minimumSize>0||e);e=!1;let i=this.viewItems.map(a=>e=a.maximumSize-a.size>0||e),n=[...this.viewItems].reverse();e=!1;let o=n.map(a=>e=a.size-a.minimumSize>0||e).reverse();e=!1;let r=n.map(a=>e=a.maximumSize-a.size>0||e).reverse(),s=0;for(let a=0;a<this.sashes.length;a++){let d=this.sashes[a],l=this.viewItems[a];s+=l.size;let h=!(t[a]&&r[a+1]),c=!(i[a]&&o[a+1]);if(h&&c){let v=de(a,-1),p=de(a+1,this.viewItems.length),g=this.findFirstSnapIndex(v),u=this.findFirstSnapIndex(p),b=typeof g=="number"&&!this.viewItems[g].visible,_=typeof u=="number"&&!this.viewItems[u].visible;b&&o[a]&&(s>0||this.startSnappingEnabled)?this.updateSash(d,1):_&&t[a]&&(s<this._contentSize||this.endSnappingEnabled)?this.updateSash(d,0):this.updateSash(d,2)}else h&&!c?this.updateSash(d,1):!h&&c?this.updateSash(d,0):this.updateSash(d,3)}}updateSash(e,t){x(e.container,"dv-disabled",t===2),x(e.container,"dv-enabled",t===3),x(e.container,"dv-maximum",t===0),x(e.container,"dv-minimum",t===1)}createViewContainer(){let e=document.createElement("div");return e.className="dv-view-container",e}createSashContainer(){let e=document.createElement("div");return e.className="dv-sash-container",e}createContainer(){let e=document.createElement("div");return e.className=`dv-split-view-container ${this._orientation==="HORIZONTAL"?"dv-horizontal":"dv-vertical"}`,e}dispose(){this._onDidSashEnd.dispose(),this._onDidAddView.dispose(),this._onDidRemoveView.dispose();for(let e=0;e<this.element.children.length;e++)if(this.element.children.item(e)===this.element){this.element.remove();break}for(let e of this.viewItems)e.dispose();this.element.remove()}};let yo=Object.keys({orientation:void 0,descriptor:void 0,proportionalLayout:void 0,styles:void 0,margin:void 0,disableAutoResizing:void 0,className:void 0});var Je=class extends P{get onDidAddView(){return this.splitview.onDidAddView}get onDidRemoveView(){return this.splitview.onDidRemoveView}get minimumSize(){return this.splitview.minimumSize}get maximumSize(){return this.splitview.maximumSize}get orientation(){return this.splitview.orientation}get size(){return this.splitview.size}get orthogonalSize(){return this.splitview.orthogonalSize}constructor(e,t){var i;super(),this.paneItems=[],this.skipAnimation=!1,this._onDidChange=new m,this.onDidChange=this._onDidChange.event,this._orientation=(i=t.orientation)!==null&&i!==void 0?i:"VERTICAL",this.element=document.createElement("div"),this.element.className="dv-pane-container",e.appendChild(this.element),this.splitview=new me(this.element,{orientation:this._orientation,proportionalLayout:!1,descriptor:t.descriptor}),this.getPanes().forEach(n=>{let o=new P(n.onDidChangeExpansionState(()=>{this.setupAnimation(),this._onDidChange.fire(void 0)})),r={pane:n,disposable:{dispose:()=>{o.dispose()}}};this.paneItems.push(r),n.orthogonalSize=this.splitview.orthogonalSize}),this.addDisposables(this._onDidChange,this.splitview.onDidSashEnd(()=>{this._onDidChange.fire(void 0)}),this.splitview.onDidAddView(()=>{this._onDidChange.fire()}),this.splitview.onDidRemoveView(()=>{this._onDidChange.fire()}))}setViewVisible(e,t){this.splitview.setViewVisible(e,t)}addPane(e,t,i=this.splitview.length,n=!1){let o=e.onDidChangeExpansionState(()=>{this.setupAnimation(),this._onDidChange.fire(void 0)}),r={pane:e,disposable:{dispose:()=>{o.dispose()}}};this.paneItems.splice(i,0,r),e.orthogonalSize=this.splitview.orthogonalSize,this.splitview.addView(e,t,i,n)}getViewSize(e){return this.splitview.getViewSize(e)}getViewCachedVisibleSize(e){return this.splitview.getViewCachedVisibleSize(e)}getPanes(){return this.splitview.getViews()}removePane(e,t){if(e<0||e>=this.paneItems.length)throw new Error("Index out of bounds");let i=this.paneItems.splice(e,1)[0];return this.splitview.removeView(e),t?.skipDispose||(i.disposable.dispose(),i.pane.dispose()),i}moveView(e,t){if(e===t)return;let i=this.getViewCachedVisibleSize(e),n=this.removePane(e,{skipDispose:!0}),o=i===void 0?n.pane.size:Y.Invisible(i);n.disposable.dispose(),this.skipAnimation=!0;try{this.addPane(n.pane,o,t,!1)}finally{this.skipAnimation=!1}}layout(e,t){this.splitview.layout(e,t)}setupAnimation(){this.skipAnimation||(this.animationTimer&&(clearTimeout(this.animationTimer),this.animationTimer=void 0),se(this.element,"dv-animated"),this.animationTimer=setTimeout(()=>{this.animationTimer=void 0,re(this.element,"dv-animated")},200))}dispose(){super.dispose(),this.animationTimer&&(clearTimeout(this.animationTimer),this.animationTimer=void 0),this.paneItems.forEach(e=>{e.disposable.dispose(),e.pane.dispose()}),this.paneItems=[],this.splitview.dispose(),this.element.remove()}},Z=class{get minimumWidth(){return this.view.minimumWidth}get maximumWidth(){return this.view.maximumWidth}get minimumHeight(){return this.view.minimumHeight}get maximumHeight(){return this.view.maximumHeight}get priority(){return this.view.priority}get snap(){return this.view.snap}get minimumSize(){return this.orientation==="HORIZONTAL"?this.minimumHeight:this.minimumWidth}get maximumSize(){return this.orientation==="HORIZONTAL"?this.maximumHeight:this.maximumWidth}get minimumOrthogonalSize(){return this.orientation==="HORIZONTAL"?this.minimumWidth:this.minimumHeight}get maximumOrthogonalSize(){return this.orientation==="HORIZONTAL"?this.maximumWidth:this.maximumHeight}get orthogonalSize(){return this._orthogonalSize}get size(){return this._size}get element(){return this.view.element}get width(){return this.orientation==="HORIZONTAL"?this.orthogonalSize:this.size}get height(){return this.orientation==="HORIZONTAL"?this.size:this.orthogonalSize}constructor(e,t,i,n=0){this.view=e,this.orientation=t,this._onDidChange=new m,this.onDidChange=this._onDidChange.event,this._orthogonalSize=i,this._size=n,this._disposable=this.view.onDidChange(o=>{o?this._onDidChange.fire({size:this.orientation==="VERTICAL"?o.width:o.height,orthogonalSize:this.orientation==="VERTICAL"?o.height:o.width}):this._onDidChange.fire({})})}setVisible(e){this.view.setVisible&&this.view.setVisible(e)}layout(e,t){this._size=e,this._orthogonalSize=t,this.view.layout(this.width,this.height)}dispose(){this._onDidChange.dispose(),this._disposable.dispose()}},J=class bt extends P{get width(){return this.orientation==="HORIZONTAL"?this.size:this.orthogonalSize}get height(){return this.orientation==="HORIZONTAL"?this.orthogonalSize:this.size}get minimumSize(){if(this._cachedMinimumSize===void 0){let t=0;for(let i=0;i<this.children.length;i++)this.splitview.isViewVisible(i)&&(t=Math.max(t,this.children[i].minimumOrthogonalSize));this._cachedMinimumSize=t}return this._cachedMinimumSize}get maximumSize(){if(this._cachedMaximumSize===void 0){let t=Number.POSITIVE_INFINITY;for(let i=0;i<this.children.length;i++)this.splitview.isViewVisible(i)&&(t=Math.min(t,this.children[i].maximumOrthogonalSize));this._cachedMaximumSize=t}return this._cachedMaximumSize}get minimumOrthogonalSize(){return this.splitview.minimumSize}get maximumOrthogonalSize(){return this.splitview.maximumSize}get orthogonalSize(){return this._orthogonalSize}get size(){return this._size}get minimumWidth(){return this.orientation==="HORIZONTAL"?this.minimumOrthogonalSize:this.minimumSize}get minimumHeight(){return this.orientation==="HORIZONTAL"?this.minimumSize:this.minimumOrthogonalSize}get maximumWidth(){return this.orientation==="HORIZONTAL"?this.maximumOrthogonalSize:this.maximumSize}get maximumHeight(){return this.orientation==="HORIZONTAL"?this.maximumSize:this.maximumOrthogonalSize}get priority(){var t;return(t=this._cachedPriority)!==null&&t!==void 0||(this._cachedPriority=this.computePriority()),this._cachedPriority}computePriority(){if(this.children.length===0)return"normal";let t=!1,i=!1;for(let o of this.children){var n;let r=(n=o.priority)!==null&&n!==void 0?n:"normal";r==="high"?t=!0:r==="low"&&(i=!0)}return t?"high":i?"low":"normal"}invalidateCachedSizes(){this._cachedMinimumSize=void 0,this._cachedMaximumSize=void 0,this._cachedPriority=void 0,this._onDidInvalidateSizes.fire()}get disabled(){return this.splitview.disabled}set disabled(t){this.splitview.disabled=t}get margin(){return this.splitview.margin}set margin(t){this.splitview.margin=t,this.children.forEach(i=>{i instanceof bt&&(i.margin=t)})}get proportionalLayout(){return this.splitview.proportionalLayout}set proportionalLayout(t){this.splitview.proportionalLayout=t,this.children.forEach(i=>{i instanceof bt&&(i.proportionalLayout=t)})}constructor(t,i,n,o,r,s,a,d){if(super(),this.orientation=t,this.styles=n,this._childrenDisposable=O.NONE,this.children=[],this._onDidChange=new m,this.onDidChange=this._onDidChange.event,this._onDidVisibilityChange=new m,this.onDidVisibilityChange=this._onDidVisibilityChange.event,this._onDidInvalidateSizes=new m,this.onDidInvalidateSizes=this._onDidInvalidateSizes.event,this._orthogonalSize=r,this._size=o,this.element=document.createElement("div"),this.element.className="dv-branch-node",d){let l={views:d.map(h=>{var c;return{view:h.node,size:h.node.size,visible:(c=h.visible)!==null&&c!==void 0?c:!0}}),size:this.orthogonalSize};this.children=d.map(h=>h.node),this.splitview=new me(this.element,{orientation:this.orientation,descriptor:l,proportionalLayout:i,styles:n,margin:a})}else this.splitview=new me(this.element,{orientation:this.orientation,proportionalLayout:i,styles:n,margin:a}),this.splitview.layout(this.size,this.orthogonalSize);this.disabled=s,this.addDisposables(this._onDidChange,this._onDidVisibilityChange,this._onDidInvalidateSizes,this.splitview.onDidSashEnd(()=>{this._onDidChange.fire({})})),this.setupChildrenEvents()}setVisible(t){}isChildVisible(t){if(t<0||t>=this.children.length)throw new Error("Invalid index");return this.splitview.isViewVisible(t)}setChildVisible(t,i){if(t<0||t>=this.children.length)throw new Error("Invalid index");if(this.splitview.isViewVisible(t)===i)return;let n=this.splitview.contentSize===0;this.splitview.setViewVisible(t,i),this.invalidateCachedSizes();let o=this.splitview.contentSize===0;(i&&n||!i&&o)&&this._onDidVisibilityChange.fire({visible:i})}moveChild(t,i){if(t===i)return;if(t<0||t>=this.children.length)throw new Error("Invalid from index");t<i&&i--,this.splitview.moveView(t,i);let n=this._removeChild(t);this._addChild(n,i)}getChildSize(t){if(t<0||t>=this.children.length)throw new Error("Invalid index");return this.splitview.getViewSize(t)}resizeChild(t,i){if(t<0||t>=this.children.length)throw new Error("Invalid index");this.splitview.resizeView(t,i)}layout(t,i){this._size=i,this._orthogonalSize=t,this.splitview.layout(i,t)}addChild(t,i,n,o){if(n<0||n>this.children.length)throw new Error("Invalid index");this.splitview.addView(t,i,n,o),this._addChild(t,n)}getChildCachedVisibleSize(t){if(t<0||t>=this.children.length)throw new Error("Invalid index");return this.splitview.getViewCachedVisibleSize(t)}removeChild(t,i,n){if(t<0||t>=this.children.length)throw new Error("Invalid index");return this.splitview.removeView(t,i,n),this._removeChild(t)}_addChild(t,i){this.children.splice(i,0,t),this.setupChildrenEvents()}_removeChild(t){let[i]=this.children.splice(t,1);return this.setupChildrenEvents(),i}setupChildrenEvents(){this.invalidateCachedSizes(),this._childrenDisposable.dispose(),this._childrenDisposable=new P(q.any(...this.children.map(t=>t.onDidChange))(t=>{this.invalidateCachedSizes(),this._onDidChange.fire({size:t.orthogonalSize})}),...this.children.map((t,i)=>t instanceof bt?new P(t.onDidVisibilityChange(({visible:n})=>{this.setChildVisible(i,n)}),t.onDidInvalidateSizes(()=>{this.invalidateCachedSizes()})):O.NONE))}dispose(){this._childrenDisposable.dispose(),this.splitview.dispose(),this.children.forEach(t=>t.dispose()),super.dispose()}};function zt(e,t){if(e instanceof Z)return e;if(e instanceof J)return zt(e.children[t?e.children.length-1:0],t);throw new Error("invalid node")}function Tt(e,t,i,n=1){let o=e.getChildCachedVisibleSize(t);return o===void 0?i:Y.Invisible(Math.round(o*n))}function Gi(e,t,i){if(e instanceof J){let n=new J(e.orientation,e.proportionalLayout,e.styles,t,i,e.disabled,e.margin);for(let o=e.children.length-1;o>=0;o--){let r=e.children[o],s=r instanceof J?r.orthogonalSize:r.size;n.addChild(Gi(r,r.size,r.orthogonalSize),Tt(e,o,s),0,!0)}return n}else return new Z(e.view,e.orientation,i)}function At(e,t,i){if(e instanceof J){let n=new J(le(e.orientation),e.proportionalLayout,e.styles,t,i,e.disabled,e.margin),o=0,r=e.size===0?1:t/e.size;for(let s=e.children.length-1;s>=0;s--){let a=e.children[s],d=a instanceof J?a.orthogonalSize:a.size,l=e.size===0?0:Math.round(t*d/e.size);o+=l,s===0&&(l+=t-o),n.addChild(At(a,i,l),Tt(e,s,l,r),0,!0)}return n}else return new Z(e.view,le(e.orientation),i)}function Pi(e){let t=e.parentElement;if(!t)throw new Error("Invalid grid element");let i=t.firstElementChild,n=0;for(;i!==e&&i!==t.lastElementChild&&i;)i=i.nextElementSibling,n++;return n}function R(e){let t=e.parentElement;if(!t)throw new Error("Invalid grid element");if(/\bdv-grid-view\b/.test(t.className))return[];let i=Pi(t),n=t.parentElement.parentElement.parentElement;return[...R(n),i]}function Q(e,t,i){if(Et(e,t)===Xe(i)){let[n,o]=ae(t),r=o;return(i==="right"||i==="bottom")&&(r+=1),[...n,r]}else{let n=i==="right"||i==="bottom"?1:0;return[...t,n]}}function Xe(e){return e==="top"||e==="bottom"?"VERTICAL":"HORIZONTAL"}function Et(e,t){return t.length%2===0?le(e):e}let le=e=>e==="HORIZONTAL"?"VERTICAL":"HORIZONTAL";function It(e){return!!e.children}let Ot=(e,t)=>{let i=t==="VERTICAL"?e.box.width:e.box.height;if(!It(e))return typeof e.cachedVisibleSize=="number"?{type:"leaf",data:e.view.toJSON(),size:e.cachedVisibleSize,visible:!1}:{type:"leaf",data:e.view.toJSON(),size:i};let n=e.children.map(o=>Ot(o,le(t)));return typeof e.cachedVisibleSize=="number"?{type:"branch",data:n,size:e.cachedVisibleSize,visible:!1}:{type:"branch",data:n,size:i}};var Mt=class{get length(){return this._root?this._root.children.length:0}get orientation(){return this.root.orientation}set orientation(e){if(this.root.orientation===e)return;let{size:t,orthogonalSize:i}=this.root;this.root=At(this.root,i,t),this.root.layout(t,i)}get width(){return this.root.width}get height(){return this.root.height}get minimumWidth(){return this.root.minimumWidth}get minimumHeight(){return this.root.minimumHeight}get maximumWidth(){return this.root.maximumWidth}get maximumHeight(){return this.root.maximumHeight}get locked(){return this._locked}set locked(e){this._locked=e;let t=[this.root];for(;t.length>0;){let i=t.pop();i instanceof J&&(i.disabled=e,t.push(...i.children))}}get margin(){return this._margin}set margin(e){this._margin=e,this.root.margin=e}maximizedView(){var e;return(e=this._maximizedNode)===null||e===void 0?void 0:e.leaf.view}hasMaximizedView(){return this._maximizedNode!==void 0}maximizeView(e){var t;let i=R(e.element),[n,o]=this.getNode(i);if(!(o instanceof Z)||((t=this._maximizedNode)===null||t===void 0?void 0:t.leaf)===o)return;this.hasMaximizedView()&&this.exitMaximizedView(),Ot(this.getView(),this.orientation);let r=[];function s(a,d){for(let l=0;l<a.children.length;l++){let h=a.children[l];h instanceof Z?h!==d&&(a.isChildVisible(l)?a.setChildVisible(l,!1):r.push(h)):s(h,d)}}s(this.root,o),this._maximizedNode={leaf:o,hiddenOnMaximize:r},this._onDidMaximizedNodeChange.fire({view:o.view,isMaximized:!0})}exitMaximizedView(){if(!this._maximizedNode)return;let e=this._maximizedNode.hiddenOnMaximize;function t(n){for(let o=n.children.length-1;o>=0;o--){let r=n.children[o];r instanceof Z?e.includes(r)||n.setChildVisible(o,!0):t(r)}}t(this.root);let i=this._maximizedNode.leaf;this._maximizedNode=void 0,this._onDidMaximizedNodeChange.fire({view:i.view,isMaximized:!1})}serialize(){let e=this.maximizedView(),t;e&&(t=R(e.element));let i=this._onDidMaximizedNodeChange.pause();try{this.hasMaximizedView()&&this.exitMaximizedView();let n={root:Ot(this.getView(),this.orientation),width:this.width,height:this.height,orientation:this.orientation};return t&&(n.maximizedNode={location:t}),e&&this.maximizeView(e),n}finally{i.dispose()}}dispose(){this.disposable.dispose(),this._onDidChange.dispose(),this._onDidMaximizedNodeChange.dispose(),this._onDidViewVisibilityChange.dispose(),this.root.dispose(),this._maximizedNode=void 0,this.element.remove()}clear(){let e=this.root.orientation;this.root=new J(e,this.proportionalLayout,this.styles,this.root.size,this.root.orthogonalSize,this.locked,this.margin)}deserialize(e,t){let i=e.orientation,n=i==="VERTICAL"?e.height:e.width;if(this._deserialize(e.root,i,t,n),this.layout(e.width,e.height),e.maximizedNode){let o=e.maximizedNode.location,[r,s]=this.getNode(o);if(!(s instanceof Z))return;this.maximizeView(s.view)}}_deserialize(e,t,i,n){this.root=this._deserializeNode(e,t,i,n)}_deserializeNode(e,t,i,n){let o;if(e.type==="branch"){let s=e.data.map(a=>({node:this._deserializeNode(a,le(t),i,e.size),visible:a.visible}));o=new J(t,this.proportionalLayout,this.styles,e.size,n,this.locked,this.margin,s)}else{let s=i.fromJSON(e);if(typeof e.visible=="boolean"){var r;(r=s.setVisible)===null||r===void 0||r.call(s,e.visible)}o=new Z(s,t,n,e.size)}return o}get root(){return this._root}set root(e){let t=this._root;t&&(t.dispose(),this._maximizedNode=void 0,t.element.remove()),this._root=e,this.element.appendChild(this._root.element),this.disposable.value=this._root.onDidChange(i=>{this._onDidChange.fire(i)})}normalize(){if(!this._root||this._root.children.length!==1)return;let e=this.root,t=e.children[0];if(t instanceof Z)return;e.element.remove();let i=e.removeChild(0);e.dispose(),i.dispose(),this._root=Gi(t,t.size,t.orthogonalSize),this.element.appendChild(this._root.element),this.disposable.value=this._root.onDidChange(n=>{this._onDidChange.fire(n)})}insertOrthogonalSplitviewAtRoot(){if(!this._root)return;let e=this.root;if(e.element.remove(),this._root=new J(le(e.orientation),this.proportionalLayout,this.styles,this.root.orthogonalSize,this.root.size,this.locked,this.margin),e.children.length!==0)if(e.children.length===1){let t=e.children[0];e.removeChild(0).dispose(),e.dispose(),this._root.addChild(At(t,t.orthogonalSize,t.size),Y.Distribute,0)}else this._root.addChild(e,Y.Distribute,0);this.element.appendChild(this._root.element),this.disposable.value=this._root.onDidChange(t=>{this._onDidChange.fire(t)})}next(e){return this.progmaticSelect(e)}previous(e){return this.progmaticSelect(e,!0)}getView(e){let t=e?this.getNode(e)[1]:this.root;return this._getViews(t,this.orientation)}_getViews(e,t,i){let n={height:e.height,width:e.width};if(e instanceof Z)return{box:n,view:e.view,cachedVisibleSize:i};let o=[];for(let r=0;r<e.children.length;r++){let s=e.children[r],a=e.getChildCachedVisibleSize(r);o.push(this._getViews(s,le(t),a))}return{box:n,children:o,cachedVisibleSize:i}}progmaticSelect(e,t=!1){let[i,n]=this.getNode(e);if(!(n instanceof Z))throw new TypeError("invalid location");for(let o=i.length-1;o>-1;o--){let r=i[o],s=e[o]||0;if(t?s-1>-1:s+1<r.children.length)return zt(r.children[t?s-1:s+1],t)}return zt(this.root,t)}get proportionalLayout(){return this.root.proportionalLayout}set proportionalLayout(e){this.root.proportionalLayout=e}constructor(e,t,i,n,o){this.styles=t,this._locked=!1,this._margin=0,this._maximizedNode=void 0,this.disposable=new B,this._onDidChange=new m,this.onDidChange=this._onDidChange.event,this._onDidViewVisibilityChange=new m,this.onDidViewVisibilityChange=this._onDidViewVisibilityChange.event,this._onDidMaximizedNodeChange=new m,this.onDidMaximizedNodeChange=this._onDidMaximizedNodeChange.event,this.element=document.createElement("div"),this.element.className="dv-grid-view",this._locked=n??!1,this._margin=o??0,this.root=new J(i,e,t,0,0,this.locked,this.margin)}isViewVisible(e){let[t,i]=ae(e),[,n]=this.getNode(t);if(!(n instanceof J))throw new TypeError("Invalid from location");return n.isChildVisible(i)}setViewVisible(e,t){this.hasMaximizedView()&&this.exitMaximizedView();let[i,n]=ae(e),[,o]=this.getNode(i);if(!(o instanceof J))throw new TypeError("Invalid from location");this._onDidViewVisibilityChange.fire(),o.setChildVisible(n,t)}moveView(e,t,i){this.hasMaximizedView()&&this.exitMaximizedView();let[,n]=this.getNode(e);if(!(n instanceof J))throw new TypeError("Invalid location");n.moveChild(t,i)}addView(e,t,i){this.hasMaximizedView()&&this.exitMaximizedView();let[n,o]=ae(i),[r,s]=this.getNode(n);if(s instanceof J){let a=new Z(e,le(s.orientation),s.orthogonalSize);s.addChild(a,t,o)}else{let[a,...d]=[...r].reverse(),[l,...h]=[...n].reverse(),c=0,v=a.getChildCachedVisibleSize(l);typeof v=="number"&&(c=Y.Invisible(v));let p=a.getChildSize(l);a.removeChild(l,void 0,!0).dispose();let g=new J(s.orientation,this.proportionalLayout,this.styles,s.size,s.orthogonalSize,this.locked,this.margin);a.addChild(g,p,l);let u=new Z(s.view,a.orientation,s.size);g.addChild(u,c,0),typeof t!="number"&&t.type==="split"&&(t={type:"split",index:0});let b=new Z(e,a.orientation,s.size);g.addChild(b,t,o)}}remove(e,t){let i=R(e.element);return this.removeView(i,t)}removeView(e,t){this.hasMaximizedView()&&this.exitMaximizedView();let[i,n]=ae(e),[o,r]=this.getNode(i);if(!(r instanceof J))throw new TypeError("Invalid location");let s=r.children[n];if(!(s instanceof Z))throw new TypeError("Invalid location");if(r.removeChild(n,t),s.dispose(),r.children.length!==1)return s.view;let a=r.children[0];if(o.length===0)return a instanceof Z||(r.removeChild(0,t),this.root=a),s.view;let[d,...l]=[...o].reverse(),[h,...c]=[...i].reverse(),v=r.isChildVisible(0);r.removeChild(0,t);let p=d.children.map((g,u)=>d.getChildSize(u));if(d.removeChild(h,t).dispose(),a instanceof J){let g=a.children.map(u=>u instanceof J?u.orthogonalSize:u.size);p.splice(h,1,...g);for(let u=0;u<a.children.length;u++){let b=a.children[u],_=Tt(a,u,g[u]);d.addChild(b,!v&&typeof _=="number"?Y.Invisible(_):_,h+u)}for(;a.children.length>0;)a.removeChild(0)}else{let g=new Z(a.view,le(a.orientation),a.size),u=v?a.orthogonalSize:Y.Invisible(a.orthogonalSize);d.addChild(g,u,h)}a.dispose();for(let g=0;g<p.length;g++)d.resizeChild(g,p[g]);return s.view}layout(e,t){let[i,n]=this.root.orientation==="HORIZONTAL"?[t,e]:[e,t];this.root.layout(i,n)}getNode(e,t=this.root,i=[]){if(e.length===0)return[i,t];if(!(t instanceof J))throw new TypeError("Invalid location");let[n,...o]=e;if(n<0||n>=t.children.length)throw new Error("Invalid location");let r=t.children[n];return i.push(t),this.getNode(o,r,i)}};let xo=Object.keys({disableAutoResizing:void 0,proportionalLayout:void 0,orientation:void 0,hideBorders:void 0,className:void 0});var Lt=class extends P{get element(){return this._element}get disableResizing(){return this._disableResizing}set disableResizing(e){this._disableResizing=e}constructor(e,t=!1){super(),this._lastWidth=-1,this._lastHeight=-1,this._disableResizing=t,this._element=e,this.addDisposables(_e(this._element,i=>{if(this.isDisposed||this.disableResizing||!this._element.offsetParent||!He(this._element))return;let n=Math.round(i.contentRect.width),o=Math.round(i.contentRect.height);n===this._lastWidth&&o===this._lastHeight||(this._lastWidth=n,this._lastHeight=o,this.layout(n,o))}))}layoutFromElement(){if(this.disableResizing||!this._element.offsetParent||!He(this._element))return;let e=Math.round(this._element.clientWidth),t=Math.round(this._element.clientHeight);e===0||t===0||this.layout(e,t)}};let So=Pt();function Pe(e){switch(e){case"left":return"left";case"right":return"right";case"above":return"top";case"below":return"bottom";default:return"center"}}var Rt=class extends Lt{get id(){return this._id}get size(){return this._groups.size}get groups(){return Array.from(this._groups.values()).map(e=>e.value)}get width(){return this.gridview.width}get height(){return this.gridview.height}get minimumHeight(){return this.gridview.minimumHeight}get maximumHeight(){return this.gridview.maximumHeight}get minimumWidth(){return this.gridview.minimumWidth}get maximumWidth(){return this.gridview.maximumWidth}get activeGroup(){return this._activeGroup}get locked(){return this.gridview.locked}set locked(e){this.gridview.locked=e}constructor(e,t){var i;super(document.createElement("div"),t.disableAutoResizing),this._id=So.next(),this._groups=new Map,this._onDidRemove=new m,this.onDidRemove=this._onDidRemove.event,this._onDidAdd=new m,this.onDidAdd=this._onDidAdd.event,this._onDidMaximizedChange=new m,this.onDidMaximizedChange=this._onDidMaximizedChange.event,this._onDidActiveChange=new m,this.onDidActiveChange=this._onDidActiveChange.event,this._bufferOnDidLayoutChange=new ui,this.onDidLayoutChange=q.map(this._bufferOnDidLayoutChange.onEvent,n=>({reasons:n})),this._onDidViewVisibilityChangeMicroTaskQueue=new ui,this.onDidViewVisibilityChangeMicroTaskQueue=this._onDidViewVisibilityChangeMicroTaskQueue.onEvent,this.element.style.height="100%",this.element.style.width="100%",this._classNames=new Be(this.element),this._classNames.setClassNames((i=t.className)!==null&&i!==void 0?i:""),e.appendChild(this.element),this.gridview=new Mt(!!t.proportionalLayout,t.styles,t.orientation,t.locked,t.margin),this.gridview.locked=!!t.locked,this.element.appendChild(this.gridview.element),this.layout(0,0,!0),this.addDisposables(this.gridview.onDidMaximizedNodeChange(n=>{this._onDidMaximizedChange.fire({panel:n.view,isMaximized:n.isMaximized})}),this.gridview.onDidViewVisibilityChange(()=>this._onDidViewVisibilityChangeMicroTaskQueue.fire()),this.onDidViewVisibilityChangeMicroTaskQueue(()=>{this.forceRelayout()}),O.from(()=>{this.element.remove()}),this.gridview.onDidChange(()=>{this._bufferOnDidLayoutChange.fire("geometry")}),q.any(this.onDidAdd,this.onDidRemove)(()=>{this._bufferOnDidLayoutChange.fire("structure")}),this.onDidActiveChange(()=>{this._bufferOnDidLayoutChange.fire("activePanel")}),this.onDidMaximizedChange(()=>{this._bufferOnDidLayoutChange.fire("geometry")}),this._onDidMaximizedChange,this._onDidViewVisibilityChangeMicroTaskQueue,this._bufferOnDidLayoutChange)}setVisible(e,t){this.gridview.setViewVisible(R(e.element),t),this._bufferOnDidLayoutChange.fire("geometry")}isVisible(e){return this.gridview.isViewVisible(R(e.element))}updateOptions(e){if("proportionalLayout"in e){var t;this.gridview.proportionalLayout=(t=e.proportionalLayout)!==null&&t!==void 0?t:!0}if(e.orientation&&(this.gridview.orientation=e.orientation),"styles"in e,"disableAutoResizing"in e){var i;this.disableResizing=(i=e.disableAutoResizing)!==null&&i!==void 0?i:!1}if("locked"in e){var n;this.locked=(n=e.locked)!==null&&n!==void 0?n:!1}if("margin"in e){var o;this.gridview.margin=(o=e.margin)!==null&&o!==void 0?o:0}if("className"in e){var r;this._classNames.setClassNames((r=e.className)!==null&&r!==void 0?r:"")}}maximizeGroup(e){this.gridview.maximizeView(e),this.doSetGroupActive(e)}isMaximizedGroup(e){return this.gridview.maximizedView()===e}exitMaximizedGroup(){this.gridview.exitMaximizedView()}hasMaximizedGroup(){return this.gridview.hasMaximizedView()}doAddGroup(e,t=[0],i,n=this.gridview){n.addView(e,i??Y.Distribute,t),this._onDidAdd.fire(e)}doRemoveGroup(e,t){if(!this._groups.has(e.id))throw new Error("invalid operation");let i=this._groups.get(e.id),n=this.gridview.remove(e,Y.Distribute);if(i&&!t?.skipDispose&&(i.disposable.dispose(),i.value.dispose(),this._groups.delete(e.id),this._onDidRemove.fire(e)),!t?.skipActive&&this._activeGroup===e){let o=Array.from(this._groups.values());this.doSetGroupActive(o.length>0?o[0].value:void 0)}return n}getPanel(e){var t;return(t=this._groups.get(e))===null||t===void 0?void 0:t.value}doSetGroupActive(e){this._activeGroup!==e&&(this._activeGroup&&this._activeGroup.setActive(!1),e&&e.setActive(!0),this._activeGroup=e,this._onDidActiveChange.fire(e))}removeGroup(e){this.doRemoveGroup(e)}activateNext(e){var t,i;if((t=e)!==null&&t!==void 0||(e={}),!e.group){if(!this.activeGroup)return;e.group=this.activeGroup}let n=R(e.group.element),o=(i=this.gridview.next(n))===null||i===void 0?void 0:i.view;this.doSetGroupActive(o)}activatePrevious(e){var t,i;if((t=e)!==null&&t!==void 0||(e={}),!e.group){if(!this.activeGroup)return;e.group=this.activeGroup}let n=R(e.group.element),o=(i=this.gridview.previous(n))===null||i===void 0?void 0:i.view;this.doSetGroupActive(o)}forceRelayout(){this.layout(this.width,this.height,!0)}layout(e,t,i){(i||e!==this.width||t!==this.height)&&(this.gridview.element.style.height=`${t}px`,this.gridview.element.style.width=`${e}px`,this.gridview.layout(e,t))}dispose(){this._onDidActiveChange.dispose(),this._onDidAdd.dispose(),this._onDidRemove.dispose();for(let e of this.groups)e.dispose();this.gridview.dispose(),super.dispose()}};function Le(e){"@babel/helpers - typeof";return Le=typeof Symbol=="function"&&typeof Symbol.iterator=="symbol"?function(t){return typeof t}:function(t){return t&&typeof Symbol=="function"&&t.constructor===Symbol&&t!==Symbol.prototype?"symbol":typeof t},Le(e)}function Co(e,t){if(Le(e)!="object"||!e)return e;var i=e[Symbol.toPrimitive];if(i!==void 0){var n=i.call(e,t||"default");if(Le(n)!="object")return n;throw new TypeError("@@toPrimitive must return a primitive value.")}return(t==="string"?String:Number)(e)}function ko(e){var t=Co(e,"string");return Le(t)=="symbol"?t:t+""}function Go(e,t,i){return(t=ko(t))in e?Object.defineProperty(e,t,{value:i,enumerable:!0,configurable:!0,writable:!0}):e[t]=i,e}function zi(e,t){var i=Object.keys(e);if(Object.getOwnPropertySymbols){var n=Object.getOwnPropertySymbols(e);t&&(n=n.filter(function(o){return Object.getOwnPropertyDescriptor(e,o).enumerable})),i.push.apply(i,n)}return i}function C(e){for(var t=1;t<arguments.length;t++){var i=arguments[t]!=null?arguments[t]:{};t%2?zi(Object(i),!0).forEach(function(n){Go(e,n,i[n])}):Object.getOwnPropertyDescriptors?Object.defineProperties(e,Object.getOwnPropertyDescriptors(i)):zi(Object(i)).forEach(function(n){Object.defineProperty(e,n,Object.getOwnPropertyDescriptor(i,n))})}return e}function Po(e,t){return e==="center"?`Tab into ${t}`:`Split ${e} of ${t}`}function zo(e,t){return e==="center"?`docked into ${t}`:`split ${e} of ${t}`}let Ze={panelOpened:e=>`${e} opened`,panelClosed:e=>`${e} closed`,groupMaximized:e=>`${e} maximized`,groupRestored:e=>`${e} restored`,groupFloated:e=>`${e} floated`,groupDocked:e=>`${e} docked`,groupPoppedOut:e=>`${e} opened in a new window`,closeTab:e=>`Close ${e}`,closeTabPlain:()=>"Close",movePickTarget:(e,t,i,n)=>`Moving ${e}. Target ${t}, ${i} of ${n}. Enter to choose where, Escape to cancel.`,movePickEdge:(e,t)=>`${Po(e,t)}. Arrows to change, Enter to confirm, Escape to go back.`,moveCommitted:(e,t,i)=>`${e} ${zo(i,t)}.`,moveCancelled:()=>"Move cancelled.",moveNotAllowed:()=>"That move is not allowed.",moveFloated:e=>`${e} floated.`};function $t(e){return e?C(C({},Ze),e):Ze}var Ti=class{get minimumSize(){return this.component.minimumSize}get maximumSize(){return this.component.maximumSize}get width(){return this.component.width}get height(){return this.component.height}get length(){return this.component.length}get orientation(){return this.component.orientation}get panels(){return this.component.panels}get onDidLayoutFromJSON(){return this.component.onDidLayoutFromJSON}get onDidLayoutChange(){return this.component.onDidLayoutChange}get onDidAddView(){return this.component.onDidAddView}get onDidRemoveView(){return this.component.onDidRemoveView}constructor(e){this.component=e}removePanel(e,t){this.component.removePanel(e,t)}focus(){this.component.focus()}getPanel(e){return this.component.getPanel(e)}layout(e,t){return this.component.layout(e,t)}addPanel(e){return this.component.addPanel(e)}movePanel(e,t){this.component.movePanel(e,t)}fromJSON(e){this.component.fromJSON(e)}toJSON(){return this.component.toJSON()}clear(){this.component.clear()}updateOptions(e){this.component.updateOptions(e)}dispose(){this.component.dispose()}},ze=class{get minimumSize(){return this.component.minimumSize}get maximumSize(){return this.component.maximumSize}get width(){return this.component.width}get height(){return this.component.height}get panels(){return this.component.panels}get onDidLayoutChange(){return this.component.onDidLayoutChange}get onDidLayoutFromJSON(){return this.component.onDidLayoutFromJSON}get onDidAddView(){return this.component.onDidAddView}get onDidRemoveView(){return this.component.onDidRemoveView}get onDidDrop(){return this.component.onDidDrop}get onUnhandledDragOver(){return this.component.onUnhandledDragOver}constructor(e){this.component=e}removePanel(e){this.component.removePanel(e)}getPanel(e){return this.component.getPanel(e)}movePanel(e,t){this.component.movePanel(e,t)}focus(){this.component.focus()}layout(e,t){this.component.layout(e,t)}addPanel(e){return this.component.addPanel(e)}fromJSON(e){this.component.fromJSON(e)}toJSON(){return this.component.toJSON()}clear(){this.component.clear()}updateOptions(e){this.component.updateOptions(e)}dispose(){this.component.dispose()}},Ai=class{get width(){return this.component.width}get height(){return this.component.height}get minimumHeight(){return this.component.minimumHeight}get maximumHeight(){return this.component.maximumHeight}get minimumWidth(){return this.component.minimumWidth}get maximumWidth(){return this.component.maximumWidth}get onDidLayoutChange(){return this.component.onDidLayoutChange}get onDidAddPanel(){return this.component.onDidAddGroup}get onDidRemovePanel(){return this.component.onDidRemoveGroup}get onDidActivePanelChange(){return this.component.onDidActiveGroupChange}get onDidLayoutFromJSON(){return this.component.onDidLayoutFromJSON}get panels(){return this.component.groups}get orientation(){return this.component.orientation}set orientation(e){this.component.updateOptions({orientation:e})}constructor(e){this.component=e}focus(){this.component.focus()}layout(e,t,i=!1){this.component.layout(e,t,i)}addPanel(e){return this.component.addPanel(e)}removePanel(e,t){this.component.removePanel(e,t)}movePanel(e,t){this.component.movePanel(e,t)}getPanel(e){return this.component.getPanel(e)}fromJSON(e){return this.component.fromJSON(e)}toJSON(){return this.component.toJSON()}clear(){this.component.clear()}updateOptions(e){this.component.updateOptions(e)}dispose(){this.component.dispose()}},Ke=class{get id(){return this.component.id}get width(){return this.component.width}get height(){return this.component.height}get minimumHeight(){return this.component.minimumHeight}get maximumHeight(){return this.component.maximumHeight}get minimumWidth(){return this.component.minimumWidth}get maximumWidth(){return this.component.maximumWidth}get size(){return this.component.size}get tabGroupColors(){return this.component.tabGroupColorPalette.entries()}get totalPanels(){return this.component.totalPanels}get onDidActiveGroupChange(){return this.component.onDidActiveGroupChange}get onDidAddGroup(){return this.component.onDidAddGroup}get onDidRemoveGroup(){return this.component.onDidRemoveGroup}get onDidActivePanelChange(){return this.component.onDidActivePanelChange}get onDidPanelPinnedChange(){return this.component.onDidPanelPinnedChange}get onDidAddPanel(){return this.component.onDidAddPanel}get onDidRemovePanel(){return this.component.onDidRemovePanel}get onDidMovePanel(){return this.component.onDidMovePanel}get onDidLayoutFromJSON(){return this.component.onDidLayoutFromJSON}get onDidLayoutChange(){return this.component.onDidLayoutChange}get onDidDrop(){return this.component.onDidDrop}get onWillDrop(){return this.component.onWillDrop}get onWillMutateLayout(){return this.component.onWillMutateLayout}get onDidMutateLayout(){return this.component.onDidMutateLayout}get onWillShowOverlay(){return this.component.onWillShowOverlay}get onWillDragGroup(){return this.component.onWillDragGroup}get onWillDragPanel(){return this.component.onWillDragPanel}get onUnhandledDragOver(){return this.component.onUnhandledDragOver}get dndCapabilities(){return this.component.dndCapabilities}get onDidPopoutGroupSizeChange(){return this.component.onDidPopoutGroupSizeChange}get onDidPopoutGroupPositionChange(){return this.component.onDidPopoutGroupPositionChange}get onDidAddPopoutGroup(){return this.component.onDidAddPopoutGroup}get onDidRemovePopoutGroup(){return this.component.onDidRemovePopoutGroup}get onDidOpenPopoutWindowFail(){return this.component.onDidOpenPopoutWindowFail}get onWillClosePopoutWindow(){return this.component.onWillClosePopoutWindow}getPopouts(){return this.component.getPopouts()}get onDidCreateTabGroup(){return this.component.onDidCreateTabGroup}get onDidDestroyTabGroup(){return this.component.onDidDestroyTabGroup}get onDidAddPanelToTabGroup(){return this.component.onDidAddPanelToTabGroup}get onDidRemovePanelFromTabGroup(){return this.component.onDidRemovePanelFromTabGroup}get onDidTabGroupChange(){return this.component.onDidTabGroupChange}get onDidTabGroupCollapsedChange(){return this.component.onDidTabGroupCollapsedChange}get panels(){return this.component.panels}get groups(){return this.component.groups}adjacentGroupInDirection(e,t){return this.component.adjacentGroupInDirection(e,t)}get activePanel(){return this.component.activePanel}get activeGroup(){return this.component.activeGroup}get messages(){return $t(this.component.options.messages)}constructor(e){this.component=e}focus(){this.component.focus()}getPanel(e){return this.component.getGroupPanel(e)}layout(e,t,i=!1){this.component.layout(e,t,i)}addPanel(e){return this.component.withOrigin("api",()=>this.component.addPanel(e))}removePanel(e,t){this.component.withOrigin("api",()=>this.component.removePanel(e,t))}addGroup(e){return this.component.withOrigin("api",()=>this.component.addGroup(e))}serializeGroup(e){return this.component.serializeGroup(e)}addGroupFromJSON(e,t){return this.component.withOrigin("api",()=>this.component.addGroupFromJSON(e,t))}addPanelFromJSON(e,t){return this.component.withOrigin("api",()=>this.component.addPanelFromJSON(e,t))}closeAllGroups(){return this.component.withOrigin("api",()=>this.component.closeAllGroups())}removeGroup(e){this.component.withOrigin("api",()=>this.component.removeGroup(e))}getGroup(e){return this.component.getPanel(e)}addFloatingGroup(e,t){return this.component.withOrigin("api",()=>this.component.addFloatingGroup(e,t))}fromJSON(e,t){this.component.withOrigin("api",()=>this.component.fromJSON(e,t))}toJSON(){return this.component.toJSON()}clear(){this.component.withOrigin("api",()=>this.component.clear())}undo(){this.component.undo()}redo(){this.component.redo()}get canUndo(){return this.component.canUndo}get canRedo(){return this.component.canRedo}clearHistory(){this.component.clearHistory()}get onDidChangeHistory(){return this.component.onDidChangeHistory}get smartGuidesEnabled(){return this.component.smartGuidesEnabled}setSmartGuidesEnabled(e){this.component.setSmartGuidesEnabled(e)}updateSmartGuidesOptions(e){this.component.updateSmartGuidesOptions(e)}get onDidSnapFloat(){return this.component.onDidSnapFloat}get onDidSnapTogether(){return this.component.onDidSnapTogether}get popoutRestorationPromise(){return this.component.popoutRestorationPromise}activateNext(e){this.component.activateNext(e)}activatePrevious(e){this.component.activatePrevious(e)}moveToNext(e){this.activateNext(e)}moveToPrevious(e){this.activatePrevious(e)}maximizeGroup(e){this.component.withOrigin("api",()=>this.component.maximizeGroup(e.group))}hasMaximizedGroup(){return this.component.hasMaximizedGroup()}exitMaximizedGroup(){this.component.withOrigin("api",()=>this.component.exitMaximizedGroup())}get onDidMaximizedGroupChange(){return this.component.onDidMaximizedGroupChange}addPopoutGroup(e,t){return this.component.withOrigin("api",()=>this.component.addPopoutGroup(e,t))}addEdgeGroup(e,t){return this.component.addEdgeGroup(e,t)}revealEdgeGroupWithData(e,t,i){this.component.revealEdgeGroupWithData(e,t,i)}getEdgeGroup(e){return this.component.getEdgeGroup(e)}setEdgeGroupVisible(e,t){this.component.setEdgeGroupVisible(e,t)}isEdgeGroupVisible(e){return this.component.isEdgeGroupVisible(e)}removeEdgeGroup(e){this.component.removeEdgeGroup(e)}pinEdgeGroup(e){this.component.pinEdgeGroup(e)}autoHideEdgeGroup(e){this.component.autoHideEdgeGroup(e)}peekEdgeGroup(e,t){this.component.peekEdgeGroup(e,t)}updateOptions(e){this.component.updateOptions(e)}_getGroupModel(e){let t=this.component.getPanel(e);if(!t)throw new Error(`dockview: group '${e}' not found`);return t.model}createTabGroup(e){let t=this._getGroupModel(e.groupId);return this.component.withOrigin("api",()=>t.createTabGroup({label:e.label,color:e.color,componentParams:e.componentParams}))}dissolveTabGroup(e){let t=this._getGroupModel(e.groupId);this.component.withOrigin("api",()=>t.dissolveTabGroup(e.tabGroupId))}addPanelToTabGroup(e){let t=this._getGroupModel(e.groupId);this.component.withOrigin("api",()=>t.addPanelToTabGroup(e.tabGroupId,e.panelId,e.index))}removePanelFromTabGroup(e){let t=this._getGroupModel(e.groupId);this.component.withOrigin("api",()=>t.removePanelFromTabGroup(e.panelId))}getTabGroups(e){let t=this._getGroupModel(e.groupId);return e.order==="tab"?t.getTabGroupsInTabOrder():t.getTabGroups()}getTabGroupForPanel(e){return this._getGroupModel(e.groupId).getTabGroupForPanel(e.panelId)}moveTabGroup(e){this._getGroupModel(e.groupId).moveTabGroup(e.tabGroupId,e.index)}dispose(){this.component.dispose()}},Ei=class extends P{constructor(e,t){super(),this.element=e,this.callbacks=t,this.target=null,this.registerListeners()}onDragEnter(e){this.target=e.target,this.callbacks.onDragEnter(e)}onDragOver(e){e.preventDefault(),this.callbacks.onDragOver&&this.callbacks.onDragOver(e)}onDragLeave(e){this.target===e.target&&(this.target=null,this.callbacks.onDragLeave(e))}onDragEnd(e){this.target=null,this.callbacks.onDragEnd(e)}onDrop(e){this.callbacks.onDrop(e)}registerListeners(){this.addDisposables(z(this.element,"dragenter",e=>{this.onDragEnter(e)},!0)),this.addDisposables(z(this.element,"dragover",e=>{this.onDragOver(e)},!0)),this.addDisposables(z(this.element,"dragleave",e=>{this.onDragLeave(e)})),this.addDisposables(z(this.element,"dragend",e=>{this.onDragEnd(e)})),this.addDisposables(z(this.element,"drop",e=>{this.onDrop(e)}))}};let To={value:50,type:"percentage"},Ao=100,Eo=100;function Nt(){let e=document.createElement("div");e.className="dv-drop-target-dropzone";let t=document.createElement("div");return t.className="dv-drop-target-selection",e.appendChild(t),{dropzone:e,selection:t}}function Ii(e,t,i,n){var o,r,s;let a=(o=n?.smallWidthBoundary)!==null&&o!==void 0?o:Ao,d=(r=n?.smallHeightBoundary)!==null&&r!==void 0?r:Eo,l=t<a,h=i<d,c=e==="left",v=e==="right",p=e==="top",g=e==="bottom",u=!l&&v,b=!l&&c,_=!h&&p,w=!h&&g,f=1,G=(s=n?.size)!==null&&s!==void 0?s:To;return G.type==="percentage"?f=F(G.value,0,100)/100:((u||b)&&(f=F(G.value,0,t)/t),(_||w)&&(f=F(G.value,0,i)/i)),{isSmallX:l,isSmallY:h,isLeft:c,isRight:v,isTop:p,isBottom:g,rightClass:u,leftClass:b,topClass:_,bottomClass:w,size:f}}function Oi(e,t,i,n,o){let r=Ii(t,i,n,o),{rightClass:s,leftClass:a,topClass:d,bottomClass:l,size:h}=r,c={top:"0px",left:"0px",width:"100%",height:"100%"};s?(c.left=`${100*(1-h)}%`,c.width=`${100*h}%`):a?c.width=`${100*h}%`:d?c.height=`${100*h}%`:l&&(c.top=`${100*(1-h)}%`,c.height=`${100*h}%`),r.isSmallX&&r.isLeft&&(c.width="4px"),r.isSmallX&&r.isRight&&(c.left=`${i-4}px`,c.width="4px"),r.isSmallY&&r.isTop&&(c.height="4px"),r.isSmallY&&r.isBottom&&(c.top=`${n-4}px`,c.height="4px"),e.style.top=c.top,e.style.left=c.left,e.style.width=c.width,e.style.height=c.height,e.style.visibility="visible",(!e.style.transform||e.style.transform==="")&&(e.style.transform="translate3d(0, 0, 0)");let v=r.isSmallX&&(r.isLeft||r.isRight)||r.isSmallY&&(r.isTop||r.isBottom);x(e,"dv-drop-target-small-vertical",r.isSmallY),x(e,"dv-drop-target-small-horizontal",r.isSmallX),x(e,"dv-drop-target-selection-line",v),x(e,"dv-drop-target-left",r.isLeft),x(e,"dv-drop-target-right",r.isRight),x(e,"dv-drop-target-top",r.isTop),x(e,"dv-drop-target-bottom",r.isBottom),x(e,"dv-drop-target-center",t==="center")}function Io(e,t){let i=`${Math.round(t.top)}px`,n=`${Math.round(t.left)}px`,o=`${Math.round(t.width)}px`,r=`${Math.round(t.height)}px`;return e.style.top!==i||e.style.left!==n||e.style.width!==o||e.style.height!==r}function Oo(e,t){e.style.top=`${Math.round(t.top)}px`,e.style.left=`${Math.round(t.left)}px`,e.style.width=`${Math.round(t.width)}px`,e.style.height=`${Math.round(t.height)}px`,e.style.visibility="visible",(!e.style.transform||e.style.transform==="")&&(e.style.transform="translate3d(0, 0, 0)")}function Mi(e){let t=Ii(e.quadrant,e.width,e.height,e.overlayModel),{rightClass:i,leftClass:n,topClass:o,bottomClass:r,size:s}=t,a=e.outlineElement.getBoundingClientRect(),d=e.targetModel.getElements(void 0,e.outlineElement),l=d.root,h=d.overlay,c=l.getBoundingClientRect(),v=a.top-c.top,p=a.left-c.left,g={top:v,left:p,width:e.width,height:e.height};return i?(g.left=p+e.width*(1-s),g.width=e.width*s):n?g.width=e.width*s:o?g.height=e.height*s:r&&(g.top=v+e.height*(1-s),g.height=e.height*s),t.isSmallX&&t.isLeft&&(g.width=4),t.isSmallX&&t.isRight&&(g.left=p+e.width-4,g.width=4),t.isSmallY&&t.isTop&&(g.height=4),t.isSmallY&&t.isBottom&&(g.top=v+e.height-4,g.height=4),Io(h,g)?(Oo(h,g),h.className=`dv-drop-target-anchor${e.className?` ${e.className}`:""}`,x(h,"dv-drop-target-left",t.isLeft),x(h,"dv-drop-target-right",t.isRight),x(h,"dv-drop-target-top",t.isTop),x(h,"dv-drop-target-bottom",t.isBottom),x(h,"dv-drop-target-anchor-line",t.isSmallX&&(t.isLeft||t.isRight)||t.isSmallY&&(t.isTop||t.isBottom)),x(h,"dv-drop-target-center",e.quadrant==="center"),d.changed&&(x(h,"dv-drop-target-anchor-container-changed",!0),setTimeout(()=>{x(h,"dv-drop-target-anchor-container-changed",!1)},10)),{boundsChanged:!0,targetChanged:d.changed}):{boundsChanged:!1,targetChanged:d.changed}}var Li=class extends _t{get nativeEvent(){return this.options.nativeEvent}get position(){return this.options.position}get edge(){return!!this.options.edge}get edgeGroup(){return!!this.options.edgeGroup}constructor(e){super(),this.options=e}};function Vt(e){switch(e){case"above":return"top";case"below":return"bottom";case"left":return"left";case"right":return"right";case"within":return"center";default:throw new Error(`invalid direction '${e}'`)}}function Ri(e){switch(e){case"top":return"above";case"bottom":return"below";case"left":return"left";case"right":return"right";case"center":return"within";default:throw new Error(`invalid position '${e}'`)}}let Mo={value:20,type:"percentage"};var Wt=class Ve extends P{get disabled(){return this._disabled}set disabled(t){this._disabled=t}get state(){return this._state}constructor(t,i){super(),this.element=t,this.options=i,this._edge=!1,this._edgeGroup=!1,this._onDrop=new m,this.onDrop=this._onDrop.event,this._onWillShowOverlay=new m,this.onWillShowOverlay=this._onWillShowOverlay.event,this._disabled=!1,this._acceptedTargetZonesSet=new Set(this.options.acceptedTargetZones),this.dnd=new Ei(this.element,{onDragEnter:()=>{var n,o;(n=(o=this.options).getOverrideTarget)===null||n===void 0||(n=n.call(o))===null||n===void 0||n.getElements()},onDragOver:n=>{var o,r,s,a,d,l,h;if(this._disabled){this.clearOwnOverlay();return}Ve.ACTUAL_TARGET=this;let c=(o=(r=this.options).getOverrideTarget)===null||o===void 0?void 0:o.call(r);if(this._acceptedTargetZonesSet.size===0){this.clearOwnOverlay();return}let v=(s=(a=(d=this.options).getOverlayOutline)===null||a===void 0?void 0:a.call(d))!==null&&s!==void 0?s:this.element,p=v.offsetWidth,g=v.offsetHeight;if(p===0||g===0)return;let u=v.getBoundingClientRect(),b=((l=n.clientX)!==null&&l!==void 0?l:0)-u.left,_=((h=n.clientY)!==null&&h!==void 0?h:0)-u.top,w=this.resolvePosition(b,_,p,g,n);if(this.isAlreadyUsed(n)){this.removeDropTarget();return}if(w===null){this.clearOwnOverlay();return}let f=w.position;if(!this.options.canDisplayOverlay(n,f)){this.clearOwnOverlay();return}let G=new Li({nativeEvent:n,position:f,edge:w.edge,edgeGroup:w.edgeGroup});if(this._onWillShowOverlay.fire(G),G.defaultPrevented){this.clearOwnOverlay();return}if(this.markAsUsed(n),w.edge){this.clearOwnOverlay(),this._state=f,this._edge=!0,this._edgeGroup=w.edgeGroup;return}if(this._edge=!1,this._edgeGroup=!1,!c){if(!this.targetElement){let k=Nt();this.targetElement=k.dropzone,this.overlayElement=k.selection,this._state="center",v.classList.add("dv-drop-target"),v.append(this.targetElement)}}this.toggleClasses(f,p,g),this._state=f},onDragLeave:()=>{var n,o;let r=(n=(o=this.options).getOverrideTarget)===null||n===void 0?void 0:n.call(o);if(r){var s;this._state=void 0,this._edge=!1,this._edgeGroup=!1,(s=r.scheduleClear)===null||s===void 0||s.call(r);return}this.removeDropTarget()},onDragEnd:n=>{var o,r;let s=(o=(r=this.options).getOverrideTarget)===null||o===void 0?void 0:o.call(r);s&&Ve.ACTUAL_TARGET===this&&this._state&&(n.stopPropagation(),this._onDrop.fire({position:this._state,nativeEvent:n,edge:this._edge,edgeGroup:this._edgeGroup})),this.removeDropTarget(),s?.clear()},onDrop:n=>{var o,r;n.preventDefault();let s=this._state,a=this._edge,d=this._edgeGroup;this.removeDropTarget(),(o=(r=this.options).getOverrideTarget)===null||o===void 0||(o=o.call(r))===null||o===void 0||o.clear(),s&&(n.stopPropagation(),this._onDrop.fire({position:s,nativeEvent:n,edge:a,edgeGroup:d}))}}),this.addDisposables(this._onDrop,this._onWillShowOverlay,this.dnd)}setTargetZones(t){this._acceptedTargetZonesSet=new Set(t)}setOverlayModel(t){this.options.overlayModel=t}dispose(){this.removeDropTarget(),super.dispose()}markAsUsed(t){t[Ve.USED_EVENT_ID]=!0}isAlreadyUsed(t){let i=t[Ve.USED_EVENT_ID];return typeof i=="boolean"&&i}toggleClasses(t,i,n){var o,r;let s=(o=(r=this.options).getOverrideTarget)===null||o===void 0?void 0:o.call(r);if(s){var a,d,l;Mi({outlineElement:(a=(d=(l=this.options).getOverlayOutline)===null||d===void 0?void 0:d.call(l))!==null&&a!==void 0?a:this.element,targetModel:s,quadrant:t,width:i,height:n,overlayModel:this.options.overlayModel,className:this.options.className});return}this.overlayElement&&Oi(this.overlayElement,t,i,n,this.options.overlayModel)}resolvePosition(t,i,n,o,r){var s,a;let d=(s=(a=this.options).getPositionResolver)===null||s===void 0?void 0:s.call(a);if(d){let h=d.resolve({x:t,y:i,width:n,height:o,zones:this._acceptedTargetZonesSet,event:r});return h?{position:h.position,edge:!!h.edge,edgeGroup:!!h.edgeGroup}:null}let l=this.calculateQuadrant(this._acceptedTargetZonesSet,t,i,n,o);return l?{position:l,edge:!1,edgeGroup:!1}:null}calculateQuadrant(t,i,n,o,r){var s,a;let d=(s=(a=this.options.overlayModel)===null||a===void 0?void 0:a.activationSize)!==null&&s!==void 0?s:Mo;return d.type==="percentage"?$i(t,i,n,o,r,d.value):Ht(t,i,n,o,r,d.value)}clearOwnOverlay(){let t=this._state!==void 0;if(this.removeDropTarget(),t){var i,n;(i=(n=this.options).getOverrideTarget)===null||i===void 0||(i=i.call(n))===null||i===void 0||i.clear()}}removeDropTarget(){if(this._state=void 0,this._edge=!1,this._edgeGroup=!1,this.targetElement){var t;(t=this.targetElement.parentElement)===null||t===void 0||t.classList.remove("dv-drop-target"),this.targetElement.remove(),this.targetElement=void 0,this.overlayElement=void 0}}showOverlay(t){var i,n,o,r,s;let a=(i=(n=this.options).getOverrideTarget)===null||i===void 0?void 0:i.call(n),d=(o=(r=(s=this.options).getOverlayOutline)===null||r===void 0?void 0:r.call(s))!==null&&o!==void 0?o:this.element,l=d.offsetWidth,h=d.offsetHeight;if(!a&&!this.targetElement){let c=Nt();this.targetElement=c.dropzone,this.overlayElement=c.selection,d.classList.add("dv-drop-target"),d.append(this.targetElement)}this.toggleClasses(t,l,h),this._state=t}clearOverlay(){var t,i;this.removeDropTarget(),(t=(i=this.options).getOverrideTarget)===null||t===void 0||(t=t.call(i))===null||t===void 0||t.clear(),this._state=void 0}};Wt.USED_EVENT_ID="__dockview_droptarget_event_is_used__";function $i(e,t,i,n,o,r){let s=100*t/n,a=100*i/o;return e.has("left")&&s<r?"left":e.has("right")&&s>100-r?"right":e.has("top")&&a<r?"top":e.has("bottom")&&a>100-r?"bottom":e.has("center")?"center":null}function Ht(e,t,i,n,o,r){let s=a=>typeof r=="number"?r:r[a];return e.has("left")&&t<s("left")?"left":e.has("right")&&t>n-s("right")?"right":e.has("top")&&i<s("top")?"top":e.has("bottom")&&i>o-s("bottom")?"bottom":e.has("center")?"center":null}function Lo(e,t,i){var n,o,r;se(t,"dv-dragged"),t.style.top="-9999px",t.style.position="absolute",(i?.owner?yi(i.owner):((n=i?.ownerDocument)!==null&&n!==void 0?n:document).body).appendChild(t),e.setDragImage(t,(o=i?.x)!==null&&o!==void 0?o:0,(r=i?.y)!==null&&r!==void 0?r:0),setTimeout(()=>{re(t,"dv-dragged"),t.remove()},0)}var qe=class We extends P{static getInstance(){var t;return(t=We._instance)!==null&&t!==void 0||(We._instance=new We),We._instance}constructor(){super(),this._targets=new Set,this._targetByElement=new Map,this._onDragStart=new m,this.onDragStart=this._onDragStart.event,this._onDragMove=new m,this.onDragMove=this._onDragMove.event,this._onDragEnd=new m,this.onDragEnd=this._onDragEnd.event,this.addDisposables(this._onDragStart,this._onDragMove,this._onDragEnd)}get active(){return this._active}registerTarget(t){return this._targets.add(t),this._targetByElement.set(t.element,t),{dispose:()=>{this._targets.delete(t),this._targetByElement.get(t.element)===t&&this._targetByElement.delete(t.element),this._currentTarget===t&&(this._currentTarget=void 0)}}}beginDrag(t){var i,n,o,r;this._active&&this.cancel();let{pointerEvent:s,source:a}=t,d=t.getData();this._active={pointerId:s.pointerId,startX:s.clientX,startY:s.clientY,source:a},this._lastPointerEvent=s,this._onDragMoveCallback=t.onDragMove,this._onDragEndCallback=t.onDragEnd,this._dataDisposable=d,this._ghost=t.ghost,this._iframeShield=Me((i=a.ownerDocument)!==null&&i!==void 0?i:document),this._selectionShield=wi((n=a.ownerDocument)!==null&&n!==void 0?n:document);let l={clientX:s.clientX,clientY:s.clientY,pointerEvent:s};this._onDragStart.fire(l);let h=(o=(r=a.ownerDocument)===null||r===void 0?void 0:r.defaultView)!==null&&o!==void 0?o:globalThis.window;this._moveListener=z(h,"pointermove",c=>{var v;c.pointerId===((v=this._active)===null||v===void 0?void 0:v.pointerId)&&this._handleMove(c)}),this._upListener=z(h,"pointerup",c=>{var v;c.pointerId===((v=this._active)===null||v===void 0?void 0:v.pointerId)&&this._handleEnd(c,!0)}),this._cancelListener=z(h,"pointercancel",c=>{var v;c.pointerId===((v=this._active)===null||v===void 0?void 0:v.pointerId)&&this._handleEnd(c,!1)})}cancel(){var t,i;if(!this._active)return;let n=this._onDragEndCallback,o=this._lastPointerEvent;if((t=this._currentTarget)===null||t===void 0||t.handleDragLeave(),this._teardown(),(i=this._dataDisposable)===null||i===void 0||i.dispose(),this._dataDisposable=void 0,o){let r={clientX:o.clientX,clientY:o.clientY,pointerEvent:o};n?.(r,!1),this._onDragEnd.fire(C(C({},r),{},{dropped:!1}))}}_findTargetUnder(t,i){let n=(this._active?Fe(this._active.source):document).elementsFromPoint(t,i);for(let r of n){let s=r;for(;s;){var o;let a=this._targetByElement.get(s);if(a&&!(!((o=a.isHitTestTransparent)===null||o===void 0)&&o.call(a)))return a;s=s.parentElement}}}_handleMove(t){var i,n;this._lastPointerEvent=t,(i=this._ghost)===null||i===void 0||i.update(t.clientX,t.clientY);let o={clientX:t.clientX,clientY:t.clientY,pointerEvent:t},r=this._findTargetUnder(t.clientX,t.clientY);if(r!==this._currentTarget){var s;(s=this._currentTarget)===null||s===void 0||s.handleDragLeave(),this._currentTarget=r}r&&r.handleDragOver(o),(n=this._onDragMoveCallback)===null||n===void 0||n.call(this,o),this._onDragMove.fire(o)}_handleEnd(t,i){let n={clientX:t.clientX,clientY:t.clientY,pointerEvent:t};try{if(i&&this._currentTarget)this._currentTarget.handleDrop(n);else{var o;(o=this._currentTarget)===null||o===void 0||o.handleDragLeave()}}finally{let r=this._onDragEndCallback,s=this._dataDisposable;this._teardown(),this._dataDisposable=void 0,setTimeout(()=>s?.dispose(),0),r?.(n,i),this._onDragEnd.fire(C(C({},n),{},{dropped:i}))}}_teardown(){var t,i,n,o,r,s;this._currentTarget=void 0,this._active=void 0,this._lastPointerEvent=void 0,this._onDragMoveCallback=void 0,this._onDragEndCallback=void 0,(t=this._ghost)===null||t===void 0||t.dispose(),this._ghost=void 0,(i=this._iframeShield)===null||i===void 0||i.release(),this._iframeShield=void 0,(n=this._selectionShield)===null||n===void 0||n.release(),this._selectionShield=void 0,(o=this._moveListener)===null||o===void 0||o.dispose(),(r=this._upListener)===null||r===void 0||r.dispose(),(s=this._cancelListener)===null||s===void 0||s.dispose(),this._moveListener=void 0,this._upListener=void 0,this._cancelListener=void 0}};let Ro={value:20,type:"percentage"};var $o=class extends P{get disabled(){return this._disabled}set disabled(e){this._disabled=e,e&&this._removeOverlay()}get state(){return this._state}constructor(e,t){super(),this.element=e,this.options=t,this._edge=!1,this._edgeGroup=!1,this._onDrop=new m,this.onDrop=this._onDrop.event,this._onWillShowOverlay=new m,this.onWillShowOverlay=this._onWillShowOverlay.event,this._disabled=!1,this._acceptedTargetZonesSet=new Set(t.acceptedTargetZones);let i={element:this.element,handleDragOver:n=>this._onDragOver(n),handleDragLeave:()=>this._onDragLeave(),handleDrop:n=>this._onDropEvent(n),isHitTestTransparent:t.isHitTestTransparent};this.addDisposables(this._onDrop,this._onWillShowOverlay,qe.getInstance().registerTarget(i))}clearOverlay(){this._clearOwnOverlay()}setTargetZones(e){this._acceptedTargetZonesSet=new Set(e)}setOverlayModel(e){this.options.overlayModel=e}dispose(){this._removeOverlay(),super.dispose()}_onDragOver(e){var t,i,n,o,r;if(this._disabled){this._clearOwnOverlay();return}let s=(t=(i=this.options).getOverrideTarget)===null||t===void 0?void 0:t.call(i);if(this._acceptedTargetZonesSet.size===0){this._clearOwnOverlay();return}let a=(n=(o=(r=this.options).getOverlayOutline)===null||o===void 0?void 0:o.call(r))!==null&&n!==void 0?n:this.element,d=a.offsetWidth,l=a.offsetHeight;if(d===0||l===0)return;let h=a.getBoundingClientRect(),c=e.clientX-h.left,v=e.clientY-h.top,p=this._resolvePosition(c,v,d,l,e.pointerEvent);if(p===null){this._clearOwnOverlay();return}let g=p.position;if(!this.options.canDisplayOverlay(e.pointerEvent,g)){this._clearOwnOverlay();return}let u=new Li({nativeEvent:e.pointerEvent,position:g,edge:p.edge,edgeGroup:p.edgeGroup});if(this._onWillShowOverlay.fire(u),u.defaultPrevented){this._clearOwnOverlay();return}if(p.edge){this._clearOwnOverlay(),this._state=g,this._edge=!0,this._edgeGroup=p.edgeGroup;return}if(this._edge=!1,this._edgeGroup=!1,s){Mi({outlineElement:a,targetModel:s,quadrant:g,width:d,height:l,overlayModel:this.options.overlayModel,className:this.options.className}),this._state=g;return}if(!this._targetElement){let b=Nt();this._targetElement=b.dropzone,this._overlayElement=b.selection,this._state="center",this.element.classList.add("dv-drop-target"),this.element.append(this._targetElement)}this._overlayElement&&Oi(this._overlayElement,g,d,l,this.options.overlayModel),this._state=g}_onDragLeave(){var e,t;let i=(e=(t=this.options).getOverrideTarget)===null||e===void 0?void 0:e.call(t);if(i){this._state=void 0,i.clear();return}this._removeOverlay()}_onDropEvent(e){var t,i;let n=this._state,o=this._edge,r=this._edgeGroup,s=(t=(i=this.options).getOverrideTarget)===null||t===void 0?void 0:t.call(i);this._removeOverlay(),s?.clear(),n&&this._onDrop.fire({position:n,nativeEvent:e.pointerEvent,edge:o,edgeGroup:r})}_resolvePosition(e,t,i,n,o){var r,s;let a=(r=(s=this.options).getPositionResolver)===null||r===void 0?void 0:r.call(s);if(a){let l=a.resolve({x:e,y:t,width:i,height:n,zones:this._acceptedTargetZonesSet,event:o});return l?{position:l.position,edge:!!l.edge,edgeGroup:!!l.edgeGroup}:null}let d=this._calculateQuadrant(e,t,i,n);return d?{position:d,edge:!1,edgeGroup:!1}:null}_calculateQuadrant(e,t,i,n){var o,r;let s=(o=(r=this.options.overlayModel)===null||r===void 0?void 0:r.activationSize)!==null&&o!==void 0?o:Ro;return s.type==="percentage"?$i(this._acceptedTargetZonesSet,e,t,i,n,s.value):Ht(this._acceptedTargetZonesSet,e,t,i,n,s.value)}_clearOwnOverlay(){let e=this._state!==void 0;if(this._removeOverlay(),e){var t,i;(t=(i=this.options).getOverrideTarget)===null||t===void 0||(t=t.call(i))===null||t===void 0||t.clear()}}_removeOverlay(){if(this._edge=!1,this._edgeGroup=!1,this._targetElement){var e;this._state=void 0,(e=this._targetElement.parentElement)===null||e===void 0||e.classList.remove("dv-drop-target"),this._targetElement.remove(),this._targetElement=void 0,this._overlayElement=void 0}else this._state=void 0}};let No=5,Vo=250,Wo=8;var Ho=class extends P{constructor(e,t){var i;super(),this.element=e,this.options=t,this._disabled=!1,this._armed=!1,this._startX=0,this._startY=0,this._touchOnly=(i=t.touchOnly)!==null&&i!==void 0?i:!0,this.addDisposables(z(this.element,"pointerdown",n=>{this._onPointerDown(n)}))}setDisabled(e){this._disabled=e,e&&this._cancelPending()}setTouchOnly(e){this._touchOnly!==e&&(this._touchOnly=e,e&&this._cancelPending())}_shouldHandle(e){var t,i;return!(this._disabled||this._touchOnly&&e.pointerType!=="touch"&&e.pointerType!=="pen"||e.pointerType==="mouse"&&e.button!==0||!((t=(i=this.options).isCancelled)===null||t===void 0)&&t.call(i,e))}_onPointerDown(e){var t,i,n,o,r,s;if(!this._shouldHandle(e))return;this._cancelPending(),this._selectionShield=wi((t=this.element.ownerDocument)!==null&&t!==void 0?t:document),this._pendingPointerId=e.pointerId,this._startX=e.clientX,this._startY=e.clientY,this._startEvent=e;let a=e.pointerType==="touch"||e.pointerType==="pen",d=this.options.touchInitiationDelay,l=(i=typeof d=="function"?d():d)!==null&&i!==void 0?i:Vo;this._armed=!a||l<=0,a&&l>0&&Number.isFinite(l)&&(this._armTimer=setTimeout(()=>{this._armTimer=void 0,this._armed=!0},l));let h=(n=this.options.threshold)!==null&&n!==void 0?n:No,c=this.options.pressTolerance,v=(o=typeof c=="function"?c():c)!==null&&o!==void 0?o:Wo,p=(r=(s=this.element.ownerDocument)===null||s===void 0?void 0:s.defaultView)!==null&&r!==void 0?r:globalThis.window;this._pendingMoveListener=z(p,"pointermove",g=>{if(g.pointerId!==this._pendingPointerId)return;let u=g.clientX-this._startX,b=g.clientY-this._startY,_=Math.hypot(u,b);if(this._armed){_>=h&&this._beginDrag(g);return}_>v&&this._beginDrag(g)}),this._pendingUpListener=z(p,"pointerup",g=>{g.pointerId===this._pendingPointerId&&this._cancelPending()}),this._pendingCancelListener=z(p,"pointercancel",g=>{g.pointerId===this._pendingPointerId&&this._cancelPending()})}cancelPending(){this._cancelPending()}_cancelPending(){var e,t,i,n;(e=this._selectionShield)===null||e===void 0||e.release(),this._selectionShield=void 0,this._pendingPointerId=void 0,this._armTimer!==void 0&&(clearTimeout(this._armTimer),this._armTimer=void 0),this._armed=!1,(t=this._pendingMoveListener)===null||t===void 0||t.dispose(),(i=this._pendingUpListener)===null||i===void 0||i.dispose(),(n=this._pendingCancelListener)===null||n===void 0||n.dispose(),this._pendingMoveListener=void 0,this._pendingUpListener=void 0,this._pendingCancelListener=void 0,this._startEvent=void 0}_beginDrag(e){var t,i,n,o,r;let s=(t=this._startEvent)!==null&&t!==void 0?t:e;this._cancelPending();let a=s.defaultPrevented;if((i=(n=this.options).onDragStart)===null||i===void 0||i.call(n,s),s.defaultPrevented&&!a)return;let d=(o=(r=this.options).createGhost)===null||o===void 0?void 0:o.call(r,s);qe.getInstance().beginDrag({pointerEvent:e,source:this.element,getData:()=>this.options.getData(s),ghost:d,onDragMove:this.options.onDragMove,onDragEnd:this.options.onDragEnd})}dispose(){this._cancelPending(),super.dispose()}},Fo=class{constructor(e){var t,i,n,o;this._disposed=!1,this.element=e.element,this.offsetX=(t=e.offsetX)!==null&&t!==void 0?t:0,this.offsetY=(i=e.offsetY)!==null&&i!==void 0?i:0;let r=e.owner?yi(e.owner):document.body,s;Ge(r)&&typeof this.element.showPopover=="function"&&(s=this.element.ownerDocument.createElement("div"),s.popover="manual",Object.assign(s.style,{inset:"auto",margin:"0",padding:"0",border:"0",background:"transparent",color:"inherit",overflow:"visible"}),s.appendChild(this.element),this.element.style.pointerEvents="none",this.element.style.transform="none"),this.container=(n=s)!==null&&n!==void 0?n:this.element;let a=this.container.style;a.position="fixed",a.left="0px",a.top="0px",a.pointerEvents="none",a.zIndex="99999",a.opacity=String((o=e.opacity)!==null&&o!==void 0?o:.8),a.willChange="transform",a.transform=`translate3d(${e.initialX-this.offsetX}px, ${e.initialY-this.offsetY}px, 0)`,r.appendChild(this.container),s?.showPopover()}update(e,t){this._disposed||(this.container.style.transform=`translate3d(${e-this.offsetX}px, ${t-this.offsetY}px, 0)`)}dispose(){this._disposed||(this._disposed=!0,this.element.remove(),this.container!==this.element&&this.container.remove())}},Bo=class extends P{constructor(e,t){super(),this.el=e,this.opts=t,this._dataDisposable=new B,this._pointerEventsDisposable=new B,this._disabled=!!t.disabled,this.addDisposables(this._dataDisposable,this._pointerEventsDisposable,z(this.el,"dragstart",i=>{var n,o,r,s,a,d,l;if(i.defaultPrevented||this._disabled||!((n=(o=this.opts).isCancelled)===null||n===void 0)&&n.call(o,i)){i.preventDefault();return}if((r=(s=this.opts).onDragStart)===null||r===void 0||r.call(s,i),i.defaultPrevented)return;let h=Me((a=this.el.ownerDocument)!==null&&a!==void 0?a:document);this._pointerEventsDisposable.value={dispose:()=>h.release()},this.el.classList.add("dv-dragged"),setTimeout(()=>this.el.classList.remove("dv-dragged"),0),this._dataDisposable.value=this.opts.getData(i);let c=(d=(l=this.opts).createGhost)===null||d===void 0?void 0:d.call(l,i);if(c&&i.dataTransfer){var v,p,g;if(Lo(i.dataTransfer,c.element,{x:(v=c.offsetX)!==null&&v!==void 0?v:0,y:(p=c.offsetY)!==null&&p!==void 0?p:0,ownerDocument:(g=this.el.ownerDocument)!==null&&g!==void 0?g:void 0,owner:this.el}),c.dispose){let u=c.dispose;setTimeout(()=>u(),0)}}i.dataTransfer&&(i.dataTransfer.effectAllowed="move",i.dataTransfer.items.length===0&&i.dataTransfer.setData("text/plain",""))}),z(this.el,"dragend",i=>{var n,o;this._pointerEventsDisposable.dispose(),setTimeout(()=>this._dataDisposable.dispose(),0),(n=(o=this.opts).onDragEnd)===null||n===void 0||n.call(o,i)}))}setDisabled(e){this._disabled=e}setTouchOnly(e){}cancelPending(){}},Uo=class{constructor(){this.kind="html5"}createDropTarget(e,t){return new Wt(e,t)}createDragSource(e,t){return new Bo(e,t)}},Yo=class{constructor(){this.kind="pointer"}createDropTarget(e,t){return new $o(e,t)}createDragSource(e,t){let i=t.createGhost?o=>{let r=t.createGhost(o);if(!r)return;let s=new Fo({element:r.element,initialX:o.clientX,initialY:o.clientY,offsetX:r.offsetX,offsetY:r.offsetY,owner:e});if(r.dispose){let a=s.dispose.bind(s),d=r.dispose;s.dispose=()=>{a(),d()}}return s}:void 0,n=new Ho(e,{getData:t.getData,isCancelled:t.isCancelled,onDragStart:t.onDragStart,onDragEnd:t.onDragEnd?o=>t.onDragEnd(o.pointerEvent):void 0,createGhost:i,touchOnly:t.touchOnly,touchInitiationDelay:t.touchInitiationDelay,pressTolerance:t.pressTolerance,threshold:t.threshold});return t.disabled&&n.setDisabled(!0),n}};let pe=new Uo,ie=new Yo,Jo=Object.keys({disableAutoResizing:void 0,disableDnd:void 0,className:void 0});var Ni=class extends vi{constructor(e,t,i,n){super(),this.nativeEvent=e,this.position=t,this.getData=i,this.panel=n}},Vi=class extends _t{constructor(){super()}},Wi=class extends P{get isFocused(){return this._isFocused}get isActive(){return this._isActive}get isVisible(){return this._isVisible}get width(){return this._width}get height(){return this._height}constructor(e,t){super(),this.id=e,this.component=t,this._isFocused=!1,this._isActive=!1,this._isVisible=!0,this._width=0,this._height=0,this._parameters={},this.panelUpdatesDisposable=new B,this._onDidDimensionChange=new m,this.onDidDimensionsChange=this._onDidDimensionChange.event,this._onDidChangeFocus=new m,this.onDidFocusChange=this._onDidChangeFocus.event,this._onWillFocus=new m,this.onWillFocus=this._onWillFocus.event,this._onDidVisibilityChange=new m,this.onDidVisibilityChange=this._onDidVisibilityChange.event,this._onWillVisibilityChange=new m,this.onWillVisibilityChange=this._onWillVisibilityChange.event,this._onDidActiveChange=new m,this.onDidActiveChange=this._onDidActiveChange.event,this._onActiveChange=new m,this.onActiveChange=this._onActiveChange.event,this._onDidParametersChange=new m,this.onDidParametersChange=this._onDidParametersChange.event,this.addDisposables(this.onDidFocusChange(i=>{this._isFocused=i.isFocused}),this.onDidActiveChange(i=>{this._isActive=i.isActive}),this.onDidVisibilityChange(i=>{this._isVisible=i.isVisible}),this.onDidDimensionsChange(i=>{this._width=i.width,this._height=i.height}),this.panelUpdatesDisposable,this._onDidDimensionChange,this._onDidChangeFocus,this._onDidVisibilityChange,this._onDidActiveChange,this._onWillFocus,this._onActiveChange,this._onWillFocus,this._onWillVisibilityChange,this._onDidParametersChange)}getParameters(){return this._parameters}initialize(e){this.panelUpdatesDisposable.value=this._onDidParametersChange.event(t=>{this._parameters=t,e.update({params:t})})}setVisible(e){this._onWillVisibilityChange.fire({isVisible:e})}setActive(){this._onActiveChange.fire()}updateParameters(e){this._onDidParametersChange.fire(e)}},Hi=class extends Wi{constructor(e,t){super(e,t),this._onDidConstraintsChangeInternal=new m,this.onDidConstraintsChangeInternal=this._onDidConstraintsChangeInternal.event,this._onDidConstraintsChange=new m({replay:!0}),this.onDidConstraintsChange=this._onDidConstraintsChange.event,this._onDidSizeChange=new m,this.onDidSizeChange=this._onDidSizeChange.event,this.addDisposables(this._onDidConstraintsChangeInternal,this._onDidConstraintsChange,this._onDidSizeChange)}setConstraints(e){this._onDidConstraintsChangeInternal.fire(e)}setSize(e){this._onDidSizeChange.fire(e)}},Xo=class extends Hi{set pane(e){this._pane=e}constructor(e,t){super(e,t),this._onDidExpansionChange=new m({replay:!0}),this.onDidExpansionChange=this._onDidExpansionChange.event,this._onMouseEnter=new m({}),this.onMouseEnter=this._onMouseEnter.event,this._onMouseLeave=new m({}),this.onMouseLeave=this._onMouseLeave.event,this.addDisposables(this._onDidExpansionChange,this._onMouseEnter,this._onMouseLeave)}setExpanded(e){var t;(t=this._pane)===null||t===void 0||t.setExpanded(e)}get isExpanded(){var e;return!!(!((e=this._pane)===null||e===void 0)&&e.isExpanded())}},Ft=class extends P{get element(){return this._element}get width(){return this._width}get height(){return this._height}get params(){var e;return(e=this._params)===null||e===void 0?void 0:e.params}constructor(e,t,i){super(),this.id=e,this.component=t,this.api=i,this._height=0,this._width=0,this._element=document.createElement("div"),this._element.tabIndex=-1,this._element.style.outline="none",this._element.style.height="100%",this._element.style.width="100%",this._element.style.overflow="hidden";let n=gi(this._element);this.addDisposables(this.api,n.onDidFocus(()=>{this.api._onDidChangeFocus.fire({isFocused:!0})}),n.onDidBlur(()=>{this.api._onDidChangeFocus.fire({isFocused:!1})}),n)}focus(){let e=new Vi;this.api._onWillFocus.fire(e),!e.defaultPrevented&&this._element.focus()}layout(e,t){this._width=e,this._height=t,this.api._onDidDimensionChange.fire({width:e,height:t}),this.part&&this._params&&this.part.update({params:this._params.params})}init(e){this._params=e,this.part=this.getComponent()}update(e){var t,i;this._params=C(C({},this._params),{},{params:C(C({},(t=this._params)===null||t===void 0?void 0:t.params),e.params)});for(let n of Object.keys(e.params))e.params[n]===void 0&&delete this._params.params[n];(i=this.part)===null||i===void 0||i.update({params:this._params.params})}toJSON(){var e,t;let i=(e=(t=this._params)===null||t===void 0?void 0:t.params)!==null&&e!==void 0?e:{};return{id:this.id,component:this.component,params:Object.keys(i).length>0?i:void 0}}dispose(){var e;this.api.dispose(),(e=this.part)===null||e===void 0||e.dispose(),super.dispose()}},Fi=class extends Ft{set orientation(e){this._orientation=e}get orientation(){return this._orientation}get minimumSize(){return this.headerSize+(this.isExpanded()?this._minimumBodySize:0)}get maximumSize(){return this.headerSize+(this.isExpanded()?this._maximumBodySize:0)}get size(){return this._size}get orthogonalSize(){return this._orthogonalSize}set orthogonalSize(e){this._orthogonalSize=e}get minimumBodySize(){return this._minimumBodySize}set minimumBodySize(e){this._minimumBodySize=typeof e=="number"?e:0}get maximumBodySize(){return this._maximumBodySize}set maximumBodySize(e){this._maximumBodySize=typeof e=="number"?e:Number.POSITIVE_INFINITY}get headerVisible(){return this._headerVisible}set headerVisible(e){this._headerVisible=e,this.header.style.display=e?"":"none"}constructor(e){super(e.id,e.component,new Xo(e.id,e.component)),this._onDidChangeExpansionState=new m({replay:!0}),this.onDidChangeExpansionState=this._onDidChangeExpansionState.event,this._onDidChange=new m,this.onDidChange=this._onDidChange.event,this._orthogonalSize=0,this._size=0,this._isExpanded=!1,this.api.pane=this,this.api.initialize(this),this.headerSize=e.headerSize,this.headerComponent=e.headerComponent,this._minimumBodySize=e.minimumBodySize,this._maximumBodySize=e.maximumBodySize,this._isExpanded=e.isExpanded,this._headerVisible=e.isHeaderVisible,this._onDidChangeExpansionState.fire(this.isExpanded()),this._orientation=e.orientation,this.element.classList.add("dv-pane"),this.addDisposables(this.api.onWillVisibilityChange(t=>{let{isVisible:i}=t,{accessor:n}=this._params;n.setVisible(this,i)}),this.api.onDidSizeChange(t=>{this._onDidChange.fire({size:t.size})}),z(this.element,"mouseenter",t=>{this.api._onMouseEnter.fire(t)}),z(this.element,"mouseleave",t=>{this.api._onMouseLeave.fire(t)})),this.addDisposables(this._onDidChangeExpansionState,this.onDidChangeExpansionState(t=>{this.api._onDidExpansionChange.fire({isExpanded:t})}),this.api.onDidFocusChange(t=>{this.header&&(t.isFocused?se(this.header,"focused"):re(this.header,"focused"))})),this.renderOnce()}setVisible(e){this.api._onDidVisibilityChange.fire({isVisible:e})}setActive(e){this.api._onDidActiveChange.fire({isActive:e})}isExpanded(){return this._isExpanded}setExpanded(e){var t;this._isExpanded!==e&&(this._isExpanded=e,e?(this.animationTimer&&clearTimeout(this.animationTimer),this.body&&this.element.appendChild(this.body)):(this._expandedSize=this._size,this.animationTimer=setTimeout(()=>{var i;(i=this.body)===null||i===void 0||i.remove()},200)),this._onDidChange.fire(e?{size:(t=this._expandedSize)!==null&&t!==void 0?t:this.width}:{}),this._onDidChangeExpansionState.fire(e))}layout(e,t){this._size=e,this._orthogonalSize=t;let[i,n]=this.orientation==="HORIZONTAL"?[e,t]:[t,e];super.layout(i,n)}init(e){var t,i;super.init(e),typeof e.minimumBodySize=="number"&&(this.minimumBodySize=e.minimumBodySize),typeof e.maximumBodySize=="number"&&(this.maximumBodySize=e.maximumBodySize),this.bodyPart=this.getBodyComponent(),this.headerPart=this.getHeaderComponent(),this.bodyPart.init(C(C({},e),{},{api:this.api})),this.headerPart.init(C(C({},e),{},{api:this.api})),(t=this.body)===null||t===void 0||t.append(this.bodyPart.element),(i=this.header)===null||i===void 0||i.append(this.headerPart.element),typeof e.isExpanded=="boolean"&&this.setExpanded(e.isExpanded)}toJSON(){let e=this._params;return C(C({},super.toJSON()),{},{headerComponent:this.headerComponent,title:e.title})}renderOnce(){this.header=document.createElement("div"),this.header.tabIndex=0,this.header.className="dv-pane-header",this.header.style.height=`${this.headerSize}px`,this.header.style.lineHeight=`${this.headerSize}px`,this.header.style.minHeight=`${this.headerSize}px`,this.header.style.maxHeight=`${this.headerSize}px`,this.element.appendChild(this.header),this.body=document.createElement("div"),this.body.className="dv-pane-body",this.element.appendChild(this.body)}getComponent(){return{update:e=>{var t,i;(t=this.bodyPart)===null||t===void 0||t.update(e),(i=this.headerPart)===null||i===void 0||i.update(e)},dispose:()=>{var e,t;(e=this.bodyPart)===null||e===void 0||e.dispose(),(t=this.headerPart)===null||t===void 0||t.dispose()}}}},Bi=class extends Fi{constructor(e){super({id:e.id,component:e.component,headerComponent:e.headerComponent,orientation:e.orientation,isExpanded:e.isExpanded,isHeaderVisible:!0,headerSize:e.headerSize,minimumBodySize:e.minimumBodySize,maximumBodySize:e.maximumBodySize}),this._onDidDrop=new m,this.onDidDrop=this._onDidDrop.event,this._onUnhandledDragOver=new m,this.onUnhandledDragOver=this._onUnhandledDragOver.event,this.accessor=e.accessor,this.addDisposables(this._onDidDrop,this._onUnhandledDragOver),e.disableDnd||this.initDragFeatures()}initDragFeatures(){if(!this.header)return;let e=this.id,t=this.accessor.id;this.header.draggable=!0;let i={getData:()=>(ve.getInstance().setData([new Se(t,e)],Se.prototype),{dispose:()=>{ve.getInstance().clearData(Se.prototype)}})};this.html5DragSource=pe.createDragSource(this.header,i),this.pointerDragSource=ie.createDragSource(this.header,i);let o={acceptedTargetZones:["top","bottom"],overlayModel:{activationSize:{type:"percentage",value:50}},canDisplayOverlay:(r,s)=>{let a=Ce();if(a&&a.paneId!==this.id&&a.viewId===this.accessor.id)return!0;let d=new Ni(r,s,Ce,this);return this._onUnhandledDragOver.fire(d),d.isAccepted}};this.target=pe.createDropTarget(this.element,o),this.pointerTarget=ie.createDropTarget(this.element,o),this.addDisposables(this._onDidDrop,this.html5DragSource,this.pointerDragSource,this.target,this.pointerTarget,this.target.onDrop(r=>{this.onDrop(r)}),this.pointerTarget.onDrop(r=>{this.onDrop(r)}))}onDrop(e){let t=Ce();if(t?.viewId!==this.accessor.id){this._onDidDrop.fire(C(C({},e),{},{panel:this,api:new ze(this.accessor),getData:Ce}));return}let i=this._params.containerApi,n=t.paneId,o=i.getPanel(n);if(!o){this._onDidDrop.fire(C(C({},e),{},{panel:this,getData:Ce,api:new ze(this.accessor)}));return}let r=i.panels,s=r.indexOf(o),a=i.panels.indexOf(this);(e.position==="left"||e.position==="top")&&s<a&&a--,(e.position==="right"||e.position==="bottom")&&(s>a&&a++,a=Math.min(r.length-1,a)),i.movePanel(s,a)}};let Zo=0,Ko=()=>`dv-tabpanel-${Zo++}`;var Ui=class extends P{get element(){return this._element}get dimensions(){return this._dimensions}constructor(e,t){var i,n,o,r,s,a,d;super(),this.accessor=e,this.group=t,this.disposable=new B,this._onDidFocus=new m,this.onDidFocus=this._onDidFocus.event,this._onDidBlur=new m,this.onDidBlur=this._onDidBlur.event,this._onDidDimensionsChange=new m,this.onDidDimensionsChange=this._onDidDimensionsChange.event,this._element=document.createElement("div"),this._element.className="dv-content-container",this._element.tabIndex=-1,this._element.id=Ko(),this._element.setAttribute("role","tabpanel"),this.addDisposables(this._onDidFocus,this._onDidBlur,this._onDidDimensionsChange);let l=()=>{var c;return(c=t.dropTargetContainer)===null||c===void 0?void 0:c.model},h=(c,v)=>this.group.canDisplayContentOverlay(c,v);this.dropTarget=new Wt(this.element,{getOverlayOutline:()=>{var c;return((c=e.options.theme)===null||c===void 0?void 0:c.dndPanelOverlay)==="group"?this.element.parentElement:null},className:"dv-drop-target-content",acceptedTargetZones:["top","bottom","left","right","center"],canDisplayOverlay:h,getOverrideTarget:l,overlayModel:(i=(n=this.accessor).resolveDropOverlayModel)===null||i===void 0?void 0:i.call(n,"content"),getPositionResolver:()=>{var c;return(c=e.getDropPositionResolver)===null||c===void 0?void 0:c.call(e)}}),this.pointerDropTarget=ie.createDropTarget(this.element,{acceptedTargetZones:["top","bottom","left","right","center"],canDisplayOverlay:h,getOverlayOutline:()=>{var c;return((c=e.options.theme)===null||c===void 0?void 0:c.dndPanelOverlay)==="group"?this.element.parentElement:null},className:"dv-drop-target-content",getOverrideTarget:l,overlayModel:(o=(r=this.accessor).resolveDropOverlayModel)===null||o===void 0?void 0:o.call(r,"content"),getPositionResolver:()=>{var c;return(c=e.getDropPositionResolver)===null||c===void 0?void 0:c.call(e)}}),this.addDisposables(this.dropTarget,this.pointerDropTarget,(s=(a=(d=this.accessor).onDidOptionsChange)===null||a===void 0?void 0:a.call(d,()=>{var c,v,p;let g=(c=(v=(p=this.accessor).resolveDropOverlayModel)===null||v===void 0?void 0:v.call(p,"content"))!==null&&c!==void 0?c:{};this.dropTarget.setOverlayModel(g),this.pointerDropTarget.setOverlayModel(g)}))!==null&&s!==void 0?s:O.NONE)}show(){this.element.style.display=""}hide(){this.element.style.display="none"}setLabelledBy(e){e?this._element.setAttribute("aria-labelledby",e):this._element.removeAttribute("aria-labelledby")}renderPanel(e,t){var i;let n=((i=t?.asActive)!==null&&i!==void 0?i:!0)||this.group.isPanelActive(e);if(n||this.panel===e){var o;if(((o=this.panel)===null||o===void 0?void 0:o.view.content.element.parentElement)===this._element){var r,s;this.panel.view.content.element.remove(),(r=(s=this.panel.view.content).onHide)===null||r===void 0||r.call(s)}this.panel=e}let a;switch(e.api.renderer){case"onlyWhenVisible":if(this.group.renderContainer.detatch(e),n){var d,l;this._element.appendChild(e.view.content.element),(d=(l=e.view.content).onShow)===null||d===void 0||d.call(l)}a=this._element;break;case"always":e.view.content.element.parentElement===this._element&&e.view.content.element.remove(),a=this.group.renderContainer.attach({panel:e,referenceContainer:this});break;default:throw new Error(`dockview: invalid renderer type '${e.api.renderer}'`)}if(n){let h=gi(a);this.focusTracker=h;let c=new P;c.addDisposables(h,h.onDidFocus(()=>this._onDidFocus.fire()),h.onDidBlur(()=>this._onDidBlur.fire())),this.disposable.value=c}}openPanel(e){this.panel!==e&&this.renderPanel(e)}layout(e,t){var i;((i=this._dimensions)===null||i===void 0?void 0:i.width)===e&&this._dimensions.height===t||(this._dimensions={width:e,height:t},this._onDidDimensionsChange.fire(this._dimensions))}closePanel(){if(this.panel&&this.panel.api.renderer==="onlyWhenVisible"){var e,t;this.panel.view.content.element.remove(),(e=(t=this.panel.view.content).onHide)===null||e===void 0||e.call(t)}this.panel=void 0}dispose(){this.disposable.dispose(),super.dispose()}refreshFocusState(){var e;!((e=this.focusTracker)===null||e===void 0)&&e.refreshState&&this.focusTracker.refreshState()}};let je=e=>{let t=document.createElementNS("http://www.w3.org/2000/svg","svg");t.setAttributeNS(null,"height",e.height),t.setAttributeNS(null,"width",e.width),t.setAttributeNS(null,"viewBox",e.viewbox),t.setAttributeNS(null,"aria-hidden","false"),t.setAttributeNS(null,"focusable","false"),t.classList.add("dv-svg");let i=document.createElementNS("http://www.w3.org/2000/svg","path");return i.setAttributeNS(null,"d",e.path),t.appendChild(i),t},Yi=()=>je({width:"11",height:"11",viewbox:"0 0 28 28",path:"M2.1 27.3L0 25.2L11.55 13.65L0 2.1L2.1 0L13.65 11.55L25.2 0L27.3 2.1L15.75 13.65L27.3 25.2L25.2 27.3L13.65 15.75L2.1 27.3Z"}),Bt=()=>je({width:"11",height:"11",viewbox:"0 0 24 24",path:"M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H6c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z"}),qo=()=>je({width:"11",height:"11",viewbox:"0 0 24 15",path:"M12 14.15L0 2.15L2.15 0L12 9.9L21.85 0.0499992L24 2.2L12 14.15Z"}),Ji=()=>je({width:"11",height:"11",viewbox:"0 0 15 25",path:"M2.15 24.1L0 21.95L9.9 12.05L0 2.15L2.15 0L14.2 12.05L2.15 24.1Z"}),jo=500,Qo=8;var Ut=class extends P{constructor(e,t){super(),this.element=e,this.options=t,this._startX=0,this._startY=0,this.addDisposables(z(this.element,"pointerdown",i=>{this._onPointerDown(i)}))}_onPointerDown(e){var t,i,n,o,r;if((!((t=this.options.touchOnly)!==null&&t!==void 0)||t)&&e.pointerType!=="touch"&&e.pointerType!=="pen")return;this._cancelPending(),this._pointerId=e.pointerId,this._startX=e.clientX,this._startY=e.clientY;let s=(i=this.options.delay)!==null&&i!==void 0?i:jo,a=(n=this.options.tolerance)!==null&&n!==void 0?n:Qo,d=(o=(r=this.element.ownerDocument)===null||r===void 0?void 0:r.defaultView)!==null&&o!==void 0?o:globalThis.window;this._timer=setTimeout(()=>{this._timer=void 0,this._cancelPending(),this._installContextMenuGuard(d),this._installClickGuard(d),this.options.onLongPress(e)},s),this._moveListener=z(d,"pointermove",l=>{if(l.pointerId!==this._pointerId)return;let h=l.clientX-this._startX,c=l.clientY-this._startY;Math.hypot(h,c)>a&&this._cancelPending()}),this._upListener=z(d,"pointerup",l=>{l.pointerId===this._pointerId&&this._cancelPending()}),this._cancelListener=z(d,"pointercancel",l=>{l.pointerId===this._pointerId&&this._cancelPending()})}_installContextMenuGuard(e){let t,i=setTimeout(()=>t?.dispose(),500);t=z(e,"contextmenu",n=>{n.preventDefault(),clearTimeout(i),t?.dispose()},{capture:!0})}_installClickGuard(e){let t,i=setTimeout(()=>t?.dispose(),500);t=z(e,"click",n=>{Dt(n,[this.element])&&(n.preventDefault(),n.stopPropagation()),clearTimeout(i),t?.dispose()},{capture:!0})}_cancelPending(){var e,t,i;this._timer!==void 0&&(clearTimeout(this._timer),this._timer=void 0),this._pointerId=void 0,(e=this._moveListener)===null||e===void 0||e.dispose(),(t=this._upListener)===null||t===void 0||t.dispose(),(i=this._cancelListener)===null||i===void 0||i.dispose(),this._moveListener=void 0,this._upListener=void 0,this._cancelListener=void 0}dispose(){this._cancelPending(),super.dispose()}};function ne(e){if(e.disableDnd)return{html5:!1,pointer:!1,pointerHandlesMouse:!1};switch(e.dndStrategy){case"pointer":return{html5:!1,pointer:!0,pointerHandlesMouse:!0};case"html5":return{html5:!0,pointer:!1,pointerHandlesMouse:!1};default:return er()?{html5:!1,pointer:!0,pointerHandlesMouse:!0}:{html5:!0,pointer:!0,pointerHandlesMouse:!1}}}function er(){if(globalThis.window===void 0||!globalThis.matchMedia)return!1;let e=globalThis.matchMedia("(pointer: coarse)").matches,t=globalThis.matchMedia("(pointer: fine)").matches;return e&&!t}let tr=0,ir=()=>`dv-tab-${tr++}`;var Xi=class extends P{get element(){return this._element}constructor(e,t,i){var n,o,r,s,a,d,l,h;super(),this.panel=e,this.accessor=t,this.group=i,this.content=void 0,this.panelTransfer=ve.getInstance(),this._direction="horizontal",this._pinIndicator=void 0,this._onPointDown=new m,this.onPointerDown=this._onPointDown.event,this._onTabClick=new m,this.onTabClick=this._onTabClick.event,this._onDropped=new m,this.onDrop=this._onDropped.event,this._onDragStart=new m,this.onDragStart=this._onDragStart.event,this._onDragEnd=new m,this.onDragEnd=this._onDragEnd.event;let c=ne(this.accessor.options);this._element=document.createElement("div"),this._element.className="dv-tab",this._element.tabIndex=-1,this._element.draggable=c.html5,this._element.id=ir(),this._element.setAttribute("role","tab"),this._element.setAttribute("aria-selected","false"),this._element.setAttribute("aria-label",(n=this.panel.title)!==null&&n!==void 0?n:this.panel.id),this._element.dataset.tabPanelId=this.panel.id;let v=(o=this.group)===null||o===void 0||(o=o.model)===null||o===void 0?void 0:o.contentContainerId;v&&this._element.setAttribute("aria-controls",v),x(this.element,"dv-inactive-tab",!0),this._updatePinnedClasses();let p=(u,b)=>{if(this.group.locked)return!1;let _=N();if(this.accessor.id===_?.viewId){var w;return!(((w=this.accessor.options.theme)===null||w===void 0?void 0:w.tabAnimation)==="smooth"||_.tabGroupId&&_.groupId===this.group.id&&this.group.model.getTabGroupForPanel(this.panel.id))}return this.group.model.canDisplayOverlay(u,b,"tab")};this.dropTarget=pe.createDropTarget(this._element,{acceptedTargetZones:["left","right"],overlayModel:this._buildOverlayModel(),canDisplayOverlay:p,getOverrideTarget:()=>{var u;return(u=i.model.dropTargetContainer)===null||u===void 0?void 0:u.model}}),this.pointerDropTarget=ie.createDropTarget(this._element,{acceptedTargetZones:["left","right"],overlayModel:this._buildOverlayModel(),canDisplayOverlay:p,getOverrideTarget:()=>{var u;return(u=i.model.dropTargetContainer)===null||u===void 0?void 0:u.model}});let g={getData:()=>(this.panelTransfer.setData([new j(this.accessor.id,this.group.id,this.panel.id)],j.prototype),{dispose:()=>{this.panelTransfer.clearData(j.prototype)}}),createGhost:()=>({element:this._buildGhostElement(),offsetX:30,offsetY:-10}),onDragStart:u=>{var b;this._onDragStart.fire(u),!u.defaultPrevented&&!(u instanceof PointerEvent)&&((b=this.accessor.options.theme)===null||b===void 0?void 0:b.tabAnimation)==="smooth"&&requestAnimationFrame(()=>{x(this.element,"dv-tab--dragging",!0)})},onDragEnd:u=>{this._onDragEnd.fire(u)}};this.html5DragSource=pe.createDragSource(this._element,C(C({},g),{},{disabled:!c.html5})),this.pointerDragSource=ie.createDragSource(this._element,C(C({},g),{},{disabled:!c.pointer,touchOnly:!c.pointerHandlesMouse,isCancelled:()=>!ne(this.accessor.options).pointer})),this.onWillShowOverlay=q.any(this.dropTarget.onWillShowOverlay,this.pointerDropTarget.onWillShowOverlay),this.addDisposables(this._onPointDown,this._onTabClick,this._onDropped,this._onDragStart,this._onDragEnd,this.accessor.onDidOptionsChange(()=>{let u=this._buildOverlayModel();this.dropTarget.setOverlayModel(u),this.pointerDropTarget.setOverlayModel(u),this._updatePinnedClasses()}),(r=(s=this.panel.api)===null||s===void 0||(a=s.onDidChangePinned)===null||a===void 0?void 0:a.call(s,()=>{this._updatePinnedClasses()}))!==null&&r!==void 0?r:{dispose:()=>{}},(d=(l=this.panel.api)===null||l===void 0||(h=l.onDidTitleChange)===null||h===void 0?void 0:h.call(l,u=>{var b;this._element.setAttribute("aria-label",(b=u.title)!==null&&b!==void 0?b:this.panel.id)}))!==null&&d!==void 0?d:{dispose:()=>{}},z(this._element,"dragend",()=>{x(this.element,"dv-tab--dragging",!1)}),this.html5DragSource,z(this._element,"pointerdown",u=>{this._onPointDown.fire(u)}),z(this._element,"click",u=>{this._onTabClick.fire(u)}),z(this._element,"contextmenu",u=>{var b;(b=this.accessor.contextMenuService)===null||b===void 0||b.show(this.panel,this.group,u)}),new Ut(this._element,{onLongPress:u=>{var b;this.pointerDragSource.cancelPending(),(b=this.accessor.contextMenuService)===null||b===void 0||b.show(this.panel,this.group,u)}}),this.dropTarget.onDrop(u=>{this._onDropped.fire(u)}),this.pointerDropTarget.onDrop(u=>{this._onDropped.fire(u)}),this.dropTarget,this.pointerDropTarget,this.pointerDragSource)}_updatePinnedClasses(){var e,t,i,n;let o=(e=(t=this.panel.api)===null||t===void 0?void 0:t.isPinned)!==null&&e!==void 0?e:!1,r=o&&((i=this.accessor.options.pinnedTabs)===null||i===void 0?void 0:i.compact)===!0;x(this.element,"dv-tab--pinned",o),x(this.element,"dv-tab--pinned-compact",r);let s=o&&!(!((n=this.panel.api)===null||n===void 0)&&n.tabComponent);if(s&&!this._pinIndicator){let a=document.createElement("div");a.className="dv-tab-pin",a.appendChild(Bt()),this._element.insertBefore(a,this._element.firstChild),this._pinIndicator=a}else!s&&this._pinIndicator&&(this._pinIndicator.remove(),this._pinIndicator=void 0)}setActive(e){x(this.element,"dv-active-tab",e),x(this.element,"dv-inactive-tab",!e),this._element.setAttribute("aria-selected",e?"true":"false"),this._element.tabIndex=e?0:-1}setContent(e){this.content&&this.content.element.remove(),this.content=e,this._element.appendChild(this.content.element)}_buildOverlayModel(){var e,t,i;let n=(e=(t=this.accessor).resolveDropOverlayModel)===null||e===void 0?void 0:e.call(t,"tab",this.group);if(n)return n;let o=((i=this.accessor.options.theme)===null||i===void 0?void 0:i.dndTabIndicator)==="line"?Number.POSITIVE_INFINITY:0;return{activationSize:{value:50,type:"percentage"},smallWidthBoundary:o,smallHeightBoundary:o}}setDirection(e){this._direction=e;let t=e==="vertical"?["top","bottom"]:["left","right"];this.dropTarget.setTargetZones(t),this.pointerDropTarget.setTargetZones(t)}updateDragAndDropState(){let e=ne(this.accessor.options);this._element.draggable=e.html5,this.html5DragSource.setDisabled(!e.html5),this.pointerDragSource.setDisabled(!e.pointer),this.pointerDragSource.setTouchOnly(!e.pointerHandlesMouse)}_buildGhostElement(){let e=getComputedStyle(this.element),t=this.element.cloneNode(!0),i=this._direction==="vertical",n=new Set(["writing-mode","inline-size","block-size","min-inline-size","min-block-size","max-inline-size","max-block-size","margin-inline","margin-inline-start","margin-inline-end","margin-block","margin-block-start","margin-block-end","padding-inline","padding-inline-start","padding-inline-end","padding-block","padding-block-start","padding-block-end"]);return Array.from(e).forEach(o=>{i&&n.has(o)||t.style.setProperty(o,e.getPropertyValue(o),e.getPropertyPriority(o))}),i&&(t.style.setProperty("writing-mode","horizontal-tb"),t.style.setProperty("width",e.height),t.style.setProperty("height",e.width)),t.style.position="absolute",t.classList.add("dv-tab-ghost-drag"),t}},Te=class{get kind(){return this.options.kind}get nativeEvent(){return this.event.nativeEvent}get position(){return this.event.position}get edge(){return this.event.edge}get edgeGroup(){return this.event.edgeGroup}get defaultPrevented(){return this.event.defaultPrevented}get panel(){return this.options.panel}get api(){return this.options.api}get group(){return this.options.group}preventDefault(){this.event.preventDefault()}getData(){return this.options.getData()}constructor(e,t){this.event=e,this.options=t}};let Fs=500;var Zi=class extends P{get group(){return this.groupAccessor()}constructor(e){var t,i;super(),this.panelTransfer=ve.getInstance(),this._onDragStart=new m,this.onDragStart=this._onDragStart.event,this._element=e.element,this.accessor=e.accessor;let n=e.group;this.groupAccessor=typeof n=="function"?n:()=>n,this.isFloatingMoveHandle=(t=e.isFloatingMoveHandle)!==null&&t!==void 0?t:(()=>!0);let o=ne(this.accessor.options);this._element.draggable=o.html5,x(this._element,"dv-draggable",o.html5||o.pointer),this.addDisposables(this._onDragStart);let r=()=>{let v=document.createElement("div"),p=globalThis.getComputedStyle(this._element),g=p.getPropertyValue("--dv-activegroup-visiblepanel-tab-background-color"),u=p.getPropertyValue("--dv-activegroup-visiblepanel-tab-color");return v.style.backgroundColor=g,v.style.color=u,v.style.padding="2px 8px",v.style.height="24px",v.style.fontSize="11px",v.style.lineHeight="20px",v.style.borderRadius="12px",v.style.whiteSpace="nowrap",v.style.boxSizing="border-box",v.style.display="inline-block",v.textContent=`Multiple Panels (${this.group.size})`,v},a={getData:()=>(this.panelTransfer.setData([new j(this.accessor.id,this.group.id,null)],j.prototype),{dispose:()=>{this.panelTransfer.clearData(j.prototype)}}),createGhost:()=>{var v,p;let g=(v=(p=this.accessor).buildGroupDragGhost)===null||v===void 0?void 0:v.call(p,this.group);return g||{element:r(),offsetX:30,offsetY:-10}},onDragStart:v=>{this._onDragStart.fire(v)}};this.html5DragSource=pe.createDragSource(this._element,C(C({},a),{},{disabled:!o.html5,isCancelled:v=>!!(this.group.api.location.type==="floating"&&this.isFloatingMoveHandle()&&!v.shiftKey||this.group.api.location.type==="edge"&&this.group.size===0)}));let d=()=>{var v;return((v=this.group)===null||v===void 0||(v=v.api)===null||v===void 0||(v=v.location)===null||v===void 0?void 0:v.type)==="floating"&&this.isFloatingMoveHandle()};this.pointerDragSource=ie.createDragSource(this._element,C(C({},a),{},{disabled:!o.pointer,touchOnly:!o.pointerHandlesMouse,touchInitiationDelay:()=>d()?500:250,pressTolerance:()=>d()?1/0:8,isCancelled:()=>!ne(this.accessor.options).pointer||this.group.api.location.type==="edge"&&this.group.size===0,onDragStart:v=>{var p;let g=v.defaultPrevented;this._onDragStart.fire(v),!(v.defaultPrevented&&!g)&&((p=this.getFloatingOverlay())===null||p===void 0||p.cancelPendingDrag())}}));let l=new B,h=()=>{let v=this.getFloatingOverlay();l.value=v?v.onDidStartMoving(()=>{this.pointerDragSource.cancelPending()}):O.NONE};h(),this.addDisposables(l);let c=(i=this.group)===null||i===void 0||(i=i.api)===null||i===void 0?void 0:i.onDidLocationChange;c&&this.addDisposables(c(h)),this.addDisposables(this.html5DragSource,this.pointerDragSource)}updateDragAndDropState(){let e=ne(this.accessor.options);this._element.draggable=e.html5,x(this._element,"dv-draggable",e.html5||e.pointer),this.html5DragSource.setDisabled(!e.html5),this.pointerDragSource.setDisabled(!e.pointer),this.pointerDragSource.setTouchOnly(!e.pointerHandlesMouse)}getFloatingOverlay(){var e;if(this.group)return(e=this.accessor.floatingGroups)===null||e===void 0||(e=e.find(t=>t.group===this.group))===null||e===void 0?void 0:e.overlay}},nr=class extends P{get element(){return this._element}constructor(e,t){var i,n,o,r,s,a,d;super(),this.accessor=e,this.group=t,this._onDrop=new m,this.onDrop=this._onDrop.event,this._onDragStart=new m,this.onDragStart=this._onDragStart.event,this._element=document.createElement("div"),this._element.className="dv-void-container",this.addDisposables(this._onDrop,this._onDragStart,z(this._element,"pointerdown",()=>{this.accessor.doSetGroupActive(this.group)}),z(this._element,"pointerdown",h=>{h.shiftKey&&bi(h)},!0)),this.dragSource=new Zi({element:this._element,accessor:this.accessor,group:this.group,isFloatingMoveHandle:()=>!this._element.closest(".dv-resize-container-with-titlebar")});let l=(h,c)=>{if(this.group.api.locked)return!1;let v=N();return this.accessor.id===v?.viewId?!0:t.model.canDisplayOverlay(h,c,"header_space")};this.dropTarget=pe.createDropTarget(this._element,{acceptedTargetZones:["center"],canDisplayOverlay:l,getOverrideTarget:()=>{var h;return(h=t.model.dropTargetContainer)===null||h===void 0?void 0:h.model},overlayModel:(i=(n=this.accessor).resolveDropOverlayModel)===null||i===void 0?void 0:i.call(n,"header_space",this.group)}),this.pointerDropTarget=ie.createDropTarget(this._element,{acceptedTargetZones:["center"],canDisplayOverlay:l,getOverrideTarget:()=>{var h;return(h=t.model.dropTargetContainer)===null||h===void 0?void 0:h.model},overlayModel:(o=(r=this.accessor).resolveDropOverlayModel)===null||o===void 0?void 0:o.call(r,"header_space",this.group)}),this.onWillShowOverlay=q.any(this.dropTarget.onWillShowOverlay,this.pointerDropTarget.onWillShowOverlay),this.addDisposables(this.dragSource,this.dragSource.onDragStart(h=>{this._onDragStart.fire(h)}),this.dropTarget.onDrop(h=>{this._onDrop.fire(h)}),this.pointerDropTarget.onDrop(h=>{this._onDrop.fire(h)}),this.dropTarget,this.pointerDropTarget,(s=(a=(d=this.accessor).onDidOptionsChange)===null||a===void 0?void 0:a.call(d,()=>{var h,c,v;let p=(h=(c=(v=this.accessor).resolveDropOverlayModel)===null||c===void 0?void 0:c.call(v,"header_space",this.group))!==null&&h!==void 0?h:{};this.dropTarget.setOverlayModel(p),this.pointerDropTarget.setOverlayModel(p)}))!==null&&s!==void 0?s:O.NONE)}updateDragAndDropState(){this.dragSource.updateDragAndDropState()}},Ki=class Xn extends P{get element(){return this._element}get orientation(){return this._orientation}set orientation(t){this._orientation!==t&&(this._scrollOffset=0,this._orientation=t,re(this._scrollbar,"dv-scrollbar-vertical","dv-scrollbar-horizontal"),t==="vertical"?se(this._scrollbar,"dv-scrollbar-vertical"):se(this._scrollbar,"dv-scrollbar-horizontal"))}constructor(t){super(),this.scrollableElement=t,this._scrollOffset=0,this._orientation="horizontal",this._element=document.createElement("div"),this._element.className="dv-scrollable",this._scrollbar=document.createElement("div"),this._scrollbar.className="dv-scrollbar dv-scrollbar-horizontal",this.element.appendChild(t),this.element.appendChild(this._scrollbar),this.addDisposables(z(this.element,"wheel",i=>{this._scrollOffset+=i.deltaY*Xn.MouseWheelSpeed,this.scheduleStyleUpdate()}),z(this._scrollbar,"pointerdown",i=>{var n;i.preventDefault();let o=(n=this._scrollbar.ownerDocument)!==null&&n!==void 0?n:document;x(this.element,"dv-scrollable-scrolling",!0);let r=this._orientation==="horizontal"?i.clientX:i.clientY,s=this._scrollOffset,a=l=>{let h=this._orientation==="horizontal"?l.clientX-r:l.clientY-r,c=(this._orientation==="horizontal"?this.element.clientWidth:this.element.clientHeight)/(this._orientation==="horizontal"?this.scrollableElement.scrollWidth:this.scrollableElement.scrollHeight);this._scrollOffset=s+h/c,this.scheduleStyleUpdate()},d=()=>{x(this.element,"dv-scrollable-scrolling",!1),o.removeEventListener("pointermove",a),o.removeEventListener("pointerup",d),o.removeEventListener("pointercancel",d)};o.addEventListener("pointermove",a),o.addEventListener("pointerup",d),o.addEventListener("pointercancel",d)}),z(this.element,"scroll",()=>{this.scheduleStyleUpdate()}),z(this.scrollableElement,"scroll",()=>{this._scrollOffset=this._orientation==="horizontal"?this.scrollableElement.scrollLeft:this.scrollableElement.scrollTop,this.scheduleStyleUpdate()}),_e(this.element,()=>{x(this.element,"dv-scrollable-resizing",!0),this._animationTimer&&clearTimeout(this._animationTimer),this._animationTimer=setTimeout(()=>{clearTimeout(this._animationTimer),x(this.element,"dv-scrollable-resizing",!1)},500),this.scheduleStyleUpdate()}),O.from(()=>{this._pendingStyleFrame!==void 0&&(cancelAnimationFrame(this._pendingStyleFrame),this._pendingStyleFrame=void 0),this._animationTimer!==void 0&&(clearTimeout(this._animationTimer),this._animationTimer=void 0)}))}scheduleStyleUpdate(){this._pendingStyleFrame===void 0&&(this._pendingStyleFrame=requestAnimationFrame(()=>{this._pendingStyleFrame=void 0,this.calculateScrollbarStyles()}))}calculateScrollbarStyles(){let t=this._orientation==="horizontal"?this.element.clientWidth:this.element.clientHeight,i=this._orientation==="horizontal"?this.scrollableElement.scrollWidth:this.scrollableElement.scrollHeight;if(i>t){let n=t*(t/i);this._orientation==="horizontal"?(this._scrollbar.style.width=`${n}px`,this._scrollbar.style.height=""):(this._scrollbar.style.height=`${n}px`,this._scrollbar.style.width=""),this._scrollOffset=F(this._scrollOffset,0,i-t),this._orientation==="horizontal"?this.scrollableElement.scrollLeft=this._scrollOffset:this.scrollableElement.scrollTop=this._scrollOffset;let o=this._scrollOffset/(i-t);this._orientation==="horizontal"?(this._scrollbar.style.left=`${(t-n)*o}px`,this._scrollbar.style.top=""):(this._scrollbar.style.top=`${(t-n)*o}px`,this._scrollbar.style.left="")}else this._orientation==="horizontal"?(this._scrollbar.style.width="0px",this._scrollbar.style.left="0px"):(this._scrollbar.style.height="0px",this._scrollbar.style.top="0px"),this._scrollOffset=0}};Ki.MouseWheelSpeed=1;let Yt="dv-tabs-container--wrap",or="dv-tabs-container--wrap-capped",rr="--dv-max-tab-rows",sr="--dv-wrap-vertical-tab-height";function Jt(e,t){return typeof e=="boolean"?e:!!e?.[t]}function Qe(e){return typeof e=="boolean"?e:e?Object.values(e).some(Boolean):!1}var Xt=class extends vi{constructor(e,t,i,n,o){super(),this.nativeEvent=e,this.target=t,this.position=i,this.getData=n,this.group=o}};let ar=Object.keys({disableAutoResizing:void 0,proportionalLayout:void 0,hideBorders:void 0,singleTabMode:void 0,disableFloatingGroups:void 0,floatingGroupBounds:void 0,transformFloatingGroupDrag:void 0,smartGuides:void 0,floatingGroupDragHandle:void 0,popoutUrl:void 0,nonce:void 0,defaultRenderer:void 0,defaultHeaderPosition:void 0,debug:void 0,locked:void 0,disableDnd:void 0,dndStrategy:void 0,className:void 0,noPanelsOverlay:void 0,closeEmptyGroups:void 0,groupIdGenerator:void 0,dndEdges:void 0,dropPositionResolver:void 0,dndCompass:void 0,dropSizing:void 0,theme:void 0,disableTabsOverflowList:void 0,overflow:void 0,scrollbars:void 0,getTabContextMenuItems:void 0,getTabGroupChipContextMenuItems:void 0,createTabGroupChipComponent:void 0,createGroupDragGhostComponent:void 0,dropOverlayModel:void 0,announcements:void 0,getAnnouncement:void 0,announcer:void 0,messages:void 0,keyboardNavigation:void 0,layoutHistory:void 0,autoHideEdgeGroups:void 0,dockToEdgeGroups:void 0,edgeGroupPeek:void 0,tabGroupColors:void 0,tabGroupAccent:void 0,pinnedTabs:void 0});function et(e){return!!e.referencePanel}function Zt(e){return!!e.referenceGroup}function tt(e){return!!e.referencePanel}function it(e){return!!e.referenceGroup}let nt=[{id:"grey",value:"var(--dv-tab-group-color-grey)",label:"Grey"},{id:"blue",value:"var(--dv-tab-group-color-blue)",label:"Blue"},{id:"red",value:"var(--dv-tab-group-color-red)",label:"Red"},{id:"yellow",value:"var(--dv-tab-group-color-yellow)",label:"Yellow"},{id:"green",value:"var(--dv-tab-group-color-green)",label:"Green"},{id:"pink",value:"var(--dv-tab-group-color-pink)",label:"Pink"},{id:"purple",value:"var(--dv-tab-group-color-purple)",label:"Purple"},{id:"cyan",value:"var(--dv-tab-group-color-cyan)",label:"Cyan"},{id:"orange",value:"var(--dv-tab-group-color-orange)",label:"Orange"}];var Kt=class{constructor(e,t=!0){this._entries=e.slice(),this._byId=new Map(e.map(i=>[i.id,i])),this._enabled=t}get enabled(){return this._enabled}set enabled(e){this._enabled=e}setEntries(e){this._entries=e.slice(),this._byId=new Map(e.map(t=>[t.id,t]))}entries(){return this._entries}has(e){return this._byId.has(e)}get(e){return this._byId.get(e)}defaultId(){var e;return(e=this._entries[0])===null||e===void 0?void 0:e.id}resolveValue(e){if(!this._enabled||!e)return;let t=this._byId.get(e);return t?t.value:e}};let qt;function qi(){var e;return(e=qt)!==null&&e!==void 0||(qt=new Kt(nt,!0)),qt}function ot(e,t,i){let n=(i??qi()).resolveValue(t);n===void 0?e.style.removeProperty("--dv-tab-group-color"):e.style.setProperty("--dv-tab-group-color",n)}function rt(e,t){return(t??qi()).resolveValue(e)}var ji=class extends P{get element(){return this._element}constructor(e){super(),this._palette=e,this._onClick=new m,this.onClick=this._onClick.event,this._onContextMenu=new m,this.onContextMenu=this._onContextMenu.event,this._element=document.createElement("div"),this._element.className="dv-tab-group-chip",this._element.tabIndex=0,this._label=document.createElement("span"),this._label.className="dv-tab-group-chip-label",this._element.appendChild(this._label),this.addDisposables(this._onClick,this._onContextMenu,new Ut(this._element,{onLongPress:t=>{this._onContextMenu.fire(t)}}),z(this._element,"click",t=>{this._onClick.fire(t)}),z(this._element,"contextmenu",t=>{this._onContextMenu.fire(t)}))}init(e){this._tabGroup=e.tabGroup,this.updateColor(e.tabGroup.color),this.updateLabel(e.tabGroup.label),this.updateCollapsed(e.tabGroup.collapsed),this.addDisposables(e.tabGroup.onDidChange(()=>{this._tabGroup&&(this.updateColor(this._tabGroup.color),this.updateLabel(this._tabGroup.label))}),e.tabGroup.onDidCollapseChange(t=>{this.updateCollapsed(t)}),this._onClick.event(()=>{var t;(t=this._tabGroup)===null||t===void 0||t.toggle()}))}update(e){this._tabGroup=e.tabGroup,this.updateColor(e.tabGroup.color),this.updateLabel(e.tabGroup.label),this.updateCollapsed(e.tabGroup.collapsed)}updateColor(e){var t;ot(this._element,e,this._palette),x(this._element,"dv-tab-group-chip--accent-off",((t=this._palette)===null||t===void 0?void 0:t.enabled)===!1)}updateLabel(e){this._label.textContent=e,x(this._label,"dv-tab-group-chip-label--empty",!e)}updateCollapsed(e){x(this._element,"dv-tab-group-chip--collapsed",e)}};let dr="dv-tab-group-chip-continuation",Qi=8;var en=class{get underlines(){return this._underlines}constructor(e){this._ctx=e,this._underlines=new Map,this._continuationMarkers=new Map,this._rafId=null,this._positionPending=!1}positionUnderlines(){this._positionPending||(this._positionPending=!0,requestAnimationFrame(()=>{this._positionPending=!1,this._positionUnderlinesSync()}))}trackUnderlines(){this._rafId!==null&&cancelAnimationFrame(this._rafId);let e=performance.now(),t=250,i=()=>{this._positionUnderlinesSync(),performance.now()-e<t?this._rafId=requestAnimationFrame(i):this._rafId=null};this._rafId=requestAnimationFrame(i)}syncUnderlineElements(e){for(let t of e)if(!this._underlines.has(t)){let i=document.createElement("div");i.className="dv-tab-group-underline",this._ctx.tabsList.appendChild(i),this._underlines.set(t,i)}for(let[t,i]of this._underlines)e.has(t)||(i.remove(),this._underlines.delete(t),this._clearContinuationMarkers(t))}getUnderline(e){return this._underlines.get(e)}dispose(){this._rafId!==null&&(cancelAnimationFrame(this._rafId),this._rafId=null);for(let[,e]of this._underlines)e.remove();this._underlines.clear(),this._clearContinuationMarkers()}_syncContinuationMarkers(e,t){let i=this._continuationMarkers.get(e);for(i||(i=[],this._continuationMarkers.set(e,i));i.length<t;){let n=document.createElement("div");n.className=dr,this._ctx.tabsList.appendChild(n),i.push(n)}for(;i.length>t;){let n=i.pop();n?.remove()}return i}_clearContinuationMarkers(e){if(e===void 0){for(let[,i]of this._continuationMarkers)for(let n of i)n.remove();this._continuationMarkers.clear();return}let t=this._continuationMarkers.get(e);if(t){for(let i of t)i.remove();this._continuationMarkers.delete(e)}}_contentOriginRect(){let e=this._ctx.tabsList,t=e.getBoundingClientRect();return new DOMRect(t.left-e.scrollLeft,t.top-e.scrollTop,t.width,t.height)}_positionUnderlinesSync(){let e=this._contentOriginRect(),t=this._ctx.getTabGroups(),i=this._ctx.getDirection()==="vertical",n=this._ctx.tabsList.classList.contains(Yt);n||this._clearContinuationMarkers();let o=i?e.width:e.height,r=this._ctx.getActivePanelId(),s=this._ctx.getTabMap();for(let a of t){let d=this._underlines.get(a.id);if(!d)continue;let l=a.panelIds;if(l.length===0){d.style.display="none";continue}if(d.style.display="",n){this._positionWrappedUnderline(d,a,e,s,i);continue}let h=this._ctx.getChipElement(a.id),c;if(h){let _=h.getBoundingClientRect(),w=getComputedStyle(h),f=i?Number.parseFloat(w.marginTop)||0:Number.parseFloat(w.marginLeft)||0;c=i?_.top-e.top-f:_.left-e.left-f}else{let _=l[0],w=s.get(_);if(w){let f=w.value.element.getBoundingClientRect();c=i?f.top-e.top:f.left-e.left}else c=0}let v=l[l.length-1],p=s.get(v);if(!p){i?(d.style.top=`${c}px`,d.style.height="0px",d.style.left="",d.style.width=""):(d.style.left=`${c}px`,d.style.width="0px",d.style.top="",d.style.height="");continue}let g=p.value.element.getBoundingClientRect(),u=i?g.bottom-e.top:g.right-e.left,b=u-c;if((a.collapsed||a.panelIds.some(_=>{let w=s.get(_);return w?.value.element.classList.contains("dv-tab--group-expanding")}))&&h){let _=h.getBoundingClientRect(),w=i?_.top+_.height/2-e.top:_.left+_.width/2-e.left,f=0,G=0;for(let I of a.panelIds){let S=s.get(I);if(!S)continue;let y=S.value.element;i?(f+=y.getBoundingClientRect().height,G+=y.scrollHeight):(f+=y.getBoundingClientRect().width,G+=y.scrollWidth)}let k=G>0?Math.min(1,f/G):0;c=w+(c-w)*k,u=w+(u-w)*k,b=Math.max(0,u-c)}i?(d.style.top=`${c}px`,d.style.height=`${Math.max(0,b)}px`,d.style.left="",d.style.width="",d.style.bottom=""):(d.style.left=`${c}px`,d.style.width=`${Math.max(0,b)}px`,d.style.top="",d.style.height="",d.style.bottom=""),this.applyShape(d,a,c,b,o,r,e,i)}}_positionWrappedUnderline(e,t,i,n,o){let s=rt(t.color,this._ctx.getColorPalette());if(s===void 0){e.style.display="none",this._clearContinuationMarkers(t.id);return}let{runs:a,firstRun:d}=this._computeWrappedRuns(t,i,n,o);if(a.length===0){e.style.display="none",this._clearContinuationMarkers(t.id);return}this._positionContinuationMarkers(t.id,a,d,s,o);let l=Math.min(...a.map(f=>f.left)),h=Math.max(...a.map(f=>f.right)),c=Math.min(...a.map(f=>f.top)),v=Math.max(...a.map(f=>f.bottom)),p=o?Math.max(0,h-l):i.width,g=o?i.height:Math.max(0,v-c);e.style.left=o?`${l}px`:"0px",e.style.top=o?"0px":`${c}px`,e.style.bottom="auto",e.style.width=`${p}px`,e.style.height=`${g}px`,e.style.backgroundColor="";let{svg:u,path:b}=this.ensureSvgPath(e);u.setAttribute("width",String(p)),u.setAttribute("height",String(g)),b.setAttribute("stroke",s),b.setAttribute("stroke-width",String(2));let _=this._ctx.getHeaderPosition(),w=o?_==="right":_==="bottom";b.setAttribute("d",this._wrappedPathData(a,o,w,l,c,2))}_computeWrappedRuns(e,t,i,n){let o=[],r;for(let a of e.panelIds){var s;let d=i.get(a);if(!d)continue;let l=d.value.element.getBoundingClientRect();if(l.width===0&&l.height===0)continue;let h=l.top-t.top,c=l.bottom-t.top,v=l.left-t.left,p=l.right-t.left,g=n?v:h,u=o.find(b=>Math.abs((n?b.left:b.top)-g)<=2);u?(u.top=Math.min(u.top,h),u.bottom=Math.max(u.bottom,c),u.left=Math.min(u.left,v),u.right=Math.max(u.right,p)):(u={top:h,bottom:c,left:v,right:p},o.push(u)),(s=r)!==null&&s!==void 0||(r=u)}return{runs:o,firstRun:r}}_wrappedPathData(e,t,i,n,o,r){let s="";for(let a of e)if(t){let d=i?a.right-n-r/2:a.left-n+r/2;s+=`M ${d},${a.top} L ${d},${a.bottom} `}else{let d=i?a.top-o+r/2:a.bottom-o-r/2;s+=`M ${a.left},${d} L ${a.right},${d} `}return s.trim()}_positionContinuationMarkers(e,t,i,n,o){let r=t.filter(a=>a!==i),s=this._syncContinuationMarkers(e,r.length);r.forEach((a,d)=>{let l=s[d];if(l.style.backgroundColor=n,o){let h=(a.left+a.right)/2;l.style.left=`${h-Qi/2}px`,l.style.top=`${a.top}px`}else{let h=(a.top+a.bottom)/2;l.style.left=`${a.left}px`,l.style.top=`${h-Qi/2}px`}})}ensureSvgPath(e){let t=e.firstElementChild;if(t?.tagName==="svg")return{svg:t,path:t.firstElementChild};e.replaceChildren();let i=document.createElementNS("http://www.w3.org/2000/svg","svg");i.style.display="block";let n=document.createElementNS("http://www.w3.org/2000/svg","path");return n.setAttribute("fill","none"),i.appendChild(n),e.appendChild(i),{svg:i,path:n}}},lr=class extends en{_applyStraightLine(e,t,i,n,o,r,s){let a=s?o:n,d=s?n:o;e.setAttribute("width",String(a)),e.setAttribute("height",String(d)),i.style.width=`${a}px`,i.style.height=`${d}px`,t.setAttribute("d",s?`M ${r},0 L ${r},${n}`:`M 0,${r} L ${n},${r}`)}applyShape(e,t,i,n,o,r,s,a){let l=o,h=n,c=rt(t.color,this._ctx.getColorPalette());if(h<=0||l<=0||c===void 0){e.style.display="none";return}e.style.display="";let v;r&&t.panelIds.includes(r)&&(v=this._ctx.getTabMap().get(r));let{svg:p,path:g}=this.ensureSvgPath(e);g.setAttribute("stroke",c),g.setAttribute("stroke-width",String(2));let u=2,b=this._ctx.getHeaderPosition(),_=!a&&b==="bottom",w=a&&b==="right",f,G;if(a?(f=w?l-u:u,G=w?u:l-u):(f=_?u:l-u,G=_?l-u:u),!v){this._applyStraightLine(p,g,e,h,l,f,a);return}let k=v.value.element.getBoundingClientRect(),I,S;if(a?(I=Math.max(0,k.top-s.top-i),S=Math.min(h,k.bottom-s.top-i)):(I=Math.max(0,k.left-s.left-i),S=Math.min(h,k.right-s.left-i)),S<=I){this._applyStraightLine(p,g,e,h,l,f,a);return}let y=6,E=G>f?1:-1;if(a){let T=l,A=h;p.setAttribute("width",String(T)),p.setAttribute("height",String(A)),e.style.width=`${T}px`,e.style.height=`${A}px`;let V=[`M ${f},0`,`L ${f},${I-y}`,`Q ${f},${I} ${f+E*y},${I}`,`L ${G-E*y},${I}`,`Q ${G},${I} ${G},${I+y}`,`L ${G},${S-y}`,`Q ${G},${S} ${G-E*y},${S}`,`L ${f+E*y},${S}`,`Q ${f},${S} ${f},${S+y}`,`L ${f},${A}`].join(" ");g.setAttribute("d",V)}else{let T=h,A=l;p.setAttribute("width",String(T)),p.setAttribute("height",String(A)),e.style.width=`${T}px`,e.style.height=`${A}px`;let V=[`M 0,${f}`,`L ${I-y},${f}`,`Q ${I},${f} ${I},${f+E*y}`,`L ${I},${G-E*y}`,`Q ${I},${G} ${I+y},${G}`,`L ${S-y},${G}`,`Q ${S},${G} ${S},${G-E*y}`,`L ${S},${f+E*y}`,`Q ${S},${f} ${S+y},${f}`,`L ${T},${f}`].join(" ");g.setAttribute("d",V)}}},hr=class extends en{applyShape(e,t,i,n,o,r,s,a){let l=rt(t.color,this._ctx.getColorPalette());if(n<=0||l===void 0){e.style.display="none";return}e.style.display="",e.firstElementChild&&e.replaceChildren(),e.style.backgroundColor=l,a?(e.style.width="2px",e.style.height=`${n}px`):(e.style.width=`${n}px`,e.style.height="2px")}};let cr=new Map;var vr=class{get chipRenderers(){return this._chipRenderers}get groupUnderlines(){var e,t;return(e=(t=this._indicator)===null||t===void 0?void 0:t.underlines)!==null&&e!==void 0?e:cr}get skipNextCollapseAnimation(){return this._skipNextCollapseAnimation}set skipNextCollapseAnimation(e){this._skipNextCollapseAnimation=e}constructor(e,t){this._ctx=e,this._callbacks=t,this._chipRenderers=new Map,this._indicator=null,this._skipNextCollapseAnimation=!1,this._pendingTransitionCleanups=new Map}update(){let e=this._ctx.group.model.getTabGroups(),t=new Set;for(let n of e)t.add(n.id),this._ensureChipForGroup(n);for(let[n,o]of this._chipRenderers)if(!t.has(n)){var i;o.chip.element.remove(),o.chip.dispose(),(i=o.dragSourcesDisposable)===null||i===void 0||i.dispose(),o.disposable.dispose(),this._chipRenderers.delete(n)}this.render()}refreshAccents(){for(let i of this._ctx.group.model.getTabGroups()){var e,t;let n=this._chipRenderers.get(i.id);n==null||(t=(e=n.chip).update)===null||t===void 0||t.call(e,{tabGroup:i})}this.render()}render(){var e,t;if(this._chipRenderers.size===0&&((e=(t=this._indicator)===null||t===void 0?void 0:t.underlines.size)!==null&&e!==void 0?e:0)===0)return;let i=this._ctx.group.model.getTabGroups().filter(o=>this._chipRenderers.has(o.id)),n=this._renderTabs(i);for(let o of i)n=this._collapseTabs(o)||n;this._skipNextCollapseAnimation=!1,this._syncIndicator(i,n)}_renderTabs(e){let t=new Map;for(let o of e)for(let r of o.panelIds)t.set(r,o);let i=new Set,n=!1;for(let{value:o}of this._ctx.getTabs()){let r=t.get(o.panel.id);r&&this._placeChip(r,o.panel.id,o.element)&&i.add(r.id),n=this._renderTab(o,r)||n}for(let[o,r]of this._chipRenderers)i.has(o)||r.chip.element.remove();return n}_placeChip(e,t,i){var n;if(e.panelIds[0]!==t)return!1;let o=(n=this._chipRenderers.get(e.id))===null||n===void 0?void 0:n.chip.element;return o?(o.nextSibling!==i&&this._ctx.tabsList.insertBefore(o,i),!0):!1}_syncIndicator(e,t){this._ensureIndicator(),this._indicator&&(this._indicator.syncUnderlineElements(new Set(e.map(i=>i.id))),t?this._indicator.trackUnderlines():this._indicator.positionUnderlines())}updateDirection(){let e=this._ctx.getDirection()==="vertical";for(let[,t]of this._chipRenderers){let i=e?["top"]:["left"];t.dropTarget.setTargetZones(i),t.pointerDropTarget.setTargetZones(i)}}clearChipDropOverlays(){for(let[,i]of this._chipRenderers){var e,t;(e=i.dropTarget)===null||e===void 0||e.clearOverlay(),(t=i.pointerDropTarget)===null||t===void 0||t.clearOverlay()}}snapshotChipSizes(){let e=this._ctx.getDirection()==="vertical",t=new Map;for(let[i,n]of this._chipRenderers){let o=n.chip.element,r=o.getBoundingClientRect(),s=getComputedStyle(o),a=e?Number.parseFloat(s.marginTop)+Number.parseFloat(s.marginBottom):Number.parseFloat(s.marginLeft)+Number.parseFloat(s.marginRight);t.set(i,(e?r.height:r.width)+(a||0))}return t}positionUnderlines(){var e;(e=this._indicator)===null||e===void 0||e.positionUnderlines()}trackUnderlines(){var e;(e=this._indicator)===null||e===void 0||e.trackUnderlines()}setGroupDragImage(e,t,i){if(!e.dataTransfer)return;let n=this._ctx.getDirection()==="vertical",o=this._ctx.tabsList.cloneNode(!0);n?(o.classList.remove("dv-tabs-container-vertical","dv-vertical"),o.classList.add("dv-horizontal"),o.style.writingMode="horizontal-tb",o.style.height=`${this._ctx.tabsList.offsetWidth}px`):o.style.height=`${this._ctx.tabsList.offsetHeight}px`,o.style.width="auto",o.style.overflow="visible",o.style.pointerEvents="none";let r=Array.from(o.children),s=Array.from(this._ctx.tabsList.children);for(let p=r.length-1;p>=0;p--)s[p]!==i&&r[p].remove();let a=document.createElement("div");a.className="dv-groupview dv-active-group",a.style.position="fixed",a.style.top="-10000px",a.style.left="0px",a.style.height="auto",a.style.width="auto",a.style.pointerEvents="none";let d=document.createElement("div");d.className="dv-tabs-and-actions-container",d.style.height="auto",d.style.width="auto",a.appendChild(d),d.appendChild(o),this._ctx.accessor.element.appendChild(a);let l=o.querySelector(".dv-tab-group-chip"),h=i.getBoundingClientRect(),c=e.clientX-h.left,v=e.clientY-h.top;if(l){let p=l.getBoundingClientRect(),g=a.getBoundingClientRect(),u=p.left-g.left+c,b=p.top-g.top+v;e.dataTransfer.setDragImage(a,u,b)}else e.dataTransfer.setDragImage(a,c,v);requestAnimationFrame(()=>{a.remove()})}cleanupTransition(e){var t;(t=this._pendingTransitionCleanups.get(e))===null||t===void 0||t(),this._pendingTransitionCleanups.delete(e)}updateDragAndDropState(){let e=ne(this._ctx.accessor.options);for(let o of this._chipRenderers.values()){var t,i,n;o.chip.element.draggable=e.html5,(t=o.html5DragSource)===null||t===void 0||t.setDisabled(!e.html5),(i=o.pointerDragSource)===null||i===void 0||i.setDisabled(!e.pointer),(n=o.pointerDragSource)===null||n===void 0||n.setTouchOnly(!e.pointerHandlesMouse)}}disposeChipDrag(e){var t;let i=this._chipRenderers.get(e);i&&((t=i.dragSourcesDisposable)===null||t===void 0||t.dispose(),i.html5DragSource=void 0,i.pointerDragSource=void 0,i.dragSourcesDisposable=void 0)}_buildChipGhostElement(e){let t=getComputedStyle(e),i=e.cloneNode(!0);return Array.from(t).forEach(n=>{i.style.setProperty(n,t.getPropertyValue(n),t.getPropertyPriority(n))}),i.style.position="absolute",i}disposeAll(){var e;(e=this._indicator)===null||e===void 0||e.dispose(),this._indicator=null;for(let[,i]of this._pendingTransitionCleanups)i();this._pendingTransitionCleanups.clear();for(let[,i]of this._chipRenderers){var t;i.chip.element.remove(),i.chip.dispose(),(t=i.dragSourcesDisposable)===null||t===void 0||t.dispose(),i.disposable.dispose()}this._chipRenderers.clear()}_ensureIndicator(){var e,t,i;let n=((e=(t=this._ctx.accessor.options.theme)===null||t===void 0?void 0:t.tabGroupIndicator)!==null&&e!==void 0?e:"wrap")==="none"?hr:lr;this._indicator&&!(this._indicator instanceof n)&&(this._indicator.dispose(),this._indicator=null),(i=this._indicator)!==null&&i!==void 0||(this._indicator=new n({tabsList:this._ctx.tabsList,getTabGroups:()=>this._ctx.group.model.getTabGroups(),getActivePanelId:()=>{var o;return(o=this._ctx.group.activePanel)===null||o===void 0?void 0:o.id},getTabMap:()=>this._ctx.getTabMap(),getChipElement:o=>{var r;return(r=this._chipRenderers.get(o))===null||r===void 0?void 0:r.chip.element},getDirection:()=>this._ctx.getDirection(),getHeaderPosition:()=>this._ctx.group.model.headerPosition,getColorPalette:()=>this._ctx.accessor.tabGroupColorPalette}))}_createChipDragSources(e,t){let i=ne(this._ctx.accessor.options);e.element.draggable=i.html5;let n=ve.getInstance(),o=()=>(n.setData([new j(this._ctx.accessor.id,this._ctx.group.id,null,t.id)],j.prototype),{dispose:()=>{n.clearData(j.prototype)}}),r=pe.createDragSource(e.element,{getData:o,disabled:!i.html5,isCancelled:()=>!ne(this._ctx.accessor.options).html5,onDragStart:d=>{"dataTransfer"in d&&d.dataTransfer&&this.setGroupDragImage(d,t,e.element),this._callbacks.onChipDragStart(t,e,d)},onDragEnd:d=>{var l,h;(l=(h=this._callbacks).onChipDragEnd)===null||l===void 0||l.call(h,t,e,d)}}),s=()=>{n.clearData(j.prototype)};e.element.addEventListener("dragend",s,{once:!0});let a=ie.createDragSource(e.element,{getData:o,disabled:!i.pointer,touchOnly:!i.pointerHandlesMouse,isCancelled:()=>!ne(this._ctx.accessor.options).pointer,createGhost:()=>({element:this._buildChipGhostElement(e.element),offsetX:8,offsetY:8}),onDragStart:d=>{this._callbacks.onChipDragStart(t,e,d)}});return{html5DragSource:r,pointerDragSource:a,disposable:{dispose:()=>{r.dispose(),a.dispose(),e.element.removeEventListener("dragend",s)}}}}_ensureChipForGroup(e){let t=this._chipRenderers.get(e.id);if(t){if(!t.html5DragSource){let v=this._createChipDragSources(t.chip,e);t.html5DragSource=v.html5DragSource,t.pointerDragSource=v.pointerDragSource,t.dragSourcesDisposable=v.disposable}return}let i=this._ctx.accessor.options.createTabGroupChipComponent,n=i?i(e):new ji(this._ctx.accessor.tabGroupColorPalette);n.init({tabGroup:e,api:this._ctx.accessor.api});let o=this._createChipDragSources(n,e),r=[e.onDidChange(()=>{var v;(v=n.update)===null||v===void 0||v.call(n,{tabGroup:e}),this.render()}),e.onDidPanelChange(()=>this.render()),e.onDidCollapseChange(()=>this.render())],s=v=>{var p;(p=this._chipRenderers.get(e.id))===null||p===void 0||(p=p.pointerDragSource)===null||p===void 0||p.cancelPending(),this._callbacks.onChipContextMenu(e,v)};n instanceof ji?r.push(n.onContextMenu(s)):r.push(new Ut(n.element,{onLongPress:s}),z(n.element,"contextmenu",s));let a={acceptedTargetZones:this._ctx.getDirection()==="vertical"?["top"]:["left"],overlayModel:{activationSize:{value:100,type:"percentage"}},canDisplayOverlay:(v,p)=>{if(this._ctx.group.locked||this._ctx.accessor.options.disableDnd)return!1;let g=N();if(this._ctx.accessor.id===g?.viewId){var u;return!(((u=this._ctx.accessor.options.theme)===null||u===void 0?void 0:u.tabAnimation)==="smooth"&&!g.tabGroupId)}return this._ctx.group.model.canDisplayOverlay(v,p,"tab")}},d=pe.createDropTarget(n.element,a),l=ie.createDropTarget(n.element,a),h=v=>{this._callbacks.onChipDrop(e,v)};r.push(d,d.onDrop(h),l,l.onDrop(h));let c=new P(...r);this._chipRenderers.set(e.id,{chip:n,html5DragSource:o.html5DragSource,pointerDragSource:o.pointerDragSource,dragSourcesDisposable:o.disposable,disposable:c,dropTarget:d,pointerDropTarget:l}),e.collapsed&&(this._skipNextCollapseAnimation=!0)}_renderTab(e,t){var i,n;let o=e.element;x(o,"dv-tab--grouped",!!t);let r=(i=t?.panelIds)!==null&&i!==void 0?i:[];if(x(o,"dv-tab--group-first",r[0]===e.panel.id),x(o,"dv-tab--group-last",r[r.length-1]===e.panel.id),!t)return o.classList.remove("dv-tab--group-collapsed","dv-tab--group-expanding"),o.style.removeProperty("width"),o.style.removeProperty("--dv-tab-group-color"),!1;if(ot(o,t.color,this._ctx.accessor.tabGroupColorPalette),t.collapsed||!o.classList.contains("dv-tab--group-collapsed"))return!1;let s=e.panel.id;o.classList.remove("dv-tab--group-collapsed"),o.classList.add("dv-tab--group-expanding"),(n=this._pendingTransitionCleanups.get(s))===null||n===void 0||n();let a=()=>{o.classList.remove("dv-tab--group-expanding"),o.style.removeProperty("width"),o.removeEventListener("transitionend",a),clearTimeout(d),this._pendingTransitionCleanups.delete(s)},d=setTimeout(a,300);return this._pendingTransitionCleanups.set(s,a),o.addEventListener("transitionend",a),!0}_collapseTabs(e){if(!e.collapsed)return!1;let t=this._ctx.getTabMap(),i=e.panelIds.flatMap(r=>{var s;let a=(s=t.get(r))===null||s===void 0?void 0:s.value.element;return a&&!a.classList.contains("dv-tab--group-collapsed")?[a]:[]});if(i.length===0)return!1;if(this._skipNextCollapseAnimation){let r=[];for(let s of e.panelIds){var n;let a=(n=t.get(s))===null||n===void 0?void 0:n.value.element;a&&(a.style.transition="none",a.classList.add("dv-tab--group-collapsed"),r.push(a))}ke(r[0]);for(let s of r)s.style.removeProperty("transition");return!1}let o=this._ctx.getDirection()==="vertical";for(let r of i){let s=r.getBoundingClientRect();o?r.style.height=`${s.height}px`:r.style.width=`${s.width}px`,ke(r),r.classList.add("dv-tab--group-collapsed")}return!0}};function tn(e,t,i){return e-t<i-e?t:i}var pr=class{constructor(e){this.isPinned=e,this._pinned=[],this._items=[],this._panels=new Map}get size(){return this._panels.size}toArray(){let e=[...this._pinned];for(let t of this._items){if("panel"in t){e.push(t.panel);continue}for(let i of t.tabGroup.panelIds){let n=this._panels.get(i);n&&e.push(n)}}return e}has(e){return this._panels.has(e)}tabGroupOf(e){for(let t of this._items)if("tabGroup"in t&&t.tabGroup.containsPanel(e))return t.tabGroup}tabGroups(){return this._items.flatMap(e=>"tabGroup"in e?[e.tabGroup]:[])}add(e,t,i){this._panels.set(e.id,e);let n="tabGroup"in t?i:t.index;if(this.isPinned(e)){this._pinned.splice(this.clampPinned(n),0,e);return}if("tabGroup"in t&&!t.tabGroup.isDisposed){this.addMember(e.id,t.tabGroup,t.index,()=>this.slotForIndex(i));return}this._items.splice(this.slotForIndex(n),0,{panel:e})}move(e,t){let i=this._panels.get(e);if(!i)return;if(this._pinned.includes(i)){"tabGroup"in t||(this._pinned.splice(this._pinned.indexOf(i),1),this._pinned.splice(this.clampPinned(t.index),0,i));return}let n=this.tabGroupOf(e);if("tabGroup"in t){let o=t.tabGroup;if(o.isDisposed)return;if(o===n){o.removeMember(e),o.insertMember(e,t.index);return}n&&this.leave(e);let r=this.slotOfPanel(e);this._items.splice(r,1),this.addMember(e,o,t.index,()=>r);return}this.detach(e),this._items.splice(this.slotForIndex(t.index),0,{panel:i})}reconcilePinned(){let e=[],t=this._pinned.filter(n=>!this.isPinned(n));for(let n of t)this._pinned.splice(this._pinned.indexOf(n),1);this._items.splice(0,0,...t.map(n=>({panel:n}))),e.push(...t.map(n=>({panel:n})));let i=this.toArray().filter(n=>this.isPinned(n)&&!this._pinned.includes(n));for(let n of i){let o=this.tabGroupOf(n.id);this.detach(n.id),this._pinned.push(n),e.push({panel:n,leftTabGroup:o})}return e}leave(e){let t=this.tabGroupOf(e),i=this._panels.get(e);if(!t||!i)return;let n=t.indexOfPanel(e)===0,o=this.slotOfTabGroup(t);return this.removeMember(t,e),this.slotOfTabGroup(t)===-1||n?this._items.splice(o,0,{panel:i}):this._items.splice(o+1,0,{panel:i}),t}remove(e){let t=this.tabGroupOf(e),i=this._pinned.findIndex(n=>n.id===e);return i===-1?this.detach(e):this._pinned.splice(i,1),this._panels.delete(e),t}moveTabGroup(e,t){let i=this.slotOfTabGroup(e);i!==-1&&(this._items.splice(i,1),this._items.splice(this.slotForIndex(t),0,{tabGroup:e}))}unwrap(e){let t=this.slotOfTabGroup(e);if(t===-1)return;let i=[];for(let n of e.panelIds){let o=this._panels.get(n);o&&i.push({panel:o})}this._items.splice(t,1,...i)}slotForIndex(e){let t=e-this._pinned.length,i=this._items.length,n=0;for(let o=0;o<this._items.length;o++){if(t<=n){i=o;break}let r=n+this.lengthOf(this._items[o]);if(t<r){i=tn(t,n,r)===n?o:o+1;break}n=r}return i}clampPinned(e){return Math.max(0,Math.min(e,this._pinned.length))}addMember(e,t,i,n){this.slotOfTabGroup(t)===-1&&this._items.splice(this.clampSlot(n()),0,{tabGroup:t}),t.insertMember(e,i)}detach(e){let t=this.tabGroupOf(e);if(t){this.removeMember(t,e);return}let i=this.slotOfPanel(e);i!==-1&&this._items.splice(i,1)}removeMember(e,t){if(e.removeMember(t),e.isEmpty){let i=this.slotOfTabGroup(e);i!==-1&&this._items.splice(i,1)}}lengthOf(e){return"panel"in e?1:e.tabGroup.size}clampSlot(e){return Math.max(0,Math.min(e,this._items.length))}slotOfPanel(e){return this._items.findIndex(t=>"panel"in t&&t.panel.id===e)}slotOfTabGroup(e){return this._items.findIndex(t=>"tabGroup"in t&&t.tabGroup===e)}};function ur(e,t){return e-(t!==-1&&t<e?1:0)}function nn(e){return e.sourceIndex===-1?null:e.sourceTabId}function Re(e,t){return t==="vertical"?e.height:e.width}function st(e,t){return t==="vertical"?e.top:e.left}function on(e,t){return t==="vertical"?e.clientY:e.clientX}var gr=class extends P{get _tabs(){return this.host.tabItems}get _tabMap(){return this.host.tabMap}get _tabsList(){return this.host.tabsList}get _direction(){return this.host.direction}get group(){return this.host.groupPanel}get accessor(){return this.host.component}get _tabGroupManager(){return this.host.tabGroupManager}get _wrapMode(){return this._tabsList.classList.contains(Yt)}get animState(){return this._animState}beginDrag(e,t=!1){this._animState=e,this._pendingCollapse=t}settleCollapse(e){if(this._pendingCollapse=!1,this._animState){var t,i;(i=(t=this._animState).currentInsertionIndex)!==null&&i!==void 0||(t.currentInsertionIndex=e)}return this._animState}take(){let e=this._animState;return this._animState=null,this._pendingCollapse=!1,e}remeasure(){this._animState&&(this._animState.tabPositions=this.snapshotTabPositions(),this._animState.chipSizes=this._tabGroupManager.snapshotChipSizes(),this.applyDragOverTransforms())}set voidContainerElement(e){this._voidContainer=e}constructor(e){super(),this.host=e,this._animState=null,this._pendingMarginCleanups=new Map,this._pendingCollapse=!1,this._flipTransitionCleanup=null,this._voidContainer=null,this._extendedDropZone=null,this._pointerInsideTabsList=!1,this._wrapIndicatorEl=null,this.addDisposables({dispose:()=>{var t;(t=this._flipTransitionCleanup)===null||t===void 0||t.call(this)}})}setExtendedDropZone(e){this._extendedDropZone=e}setExternalInsertionIndex(e){this._animState&&e!==this._animState.currentInsertionIndex&&(this._animState.currentInsertionIndex=e,this.applyDragOverTransforms())}clearExternalAnimState(){this._animState&&(this.resetTabTransforms(),this._animState.sourceIndex===-1?this._animState=null:this._animState.currentInsertionIndex=null)}snapshotTabPositions(){let e=new Map;for(let t of this._tabs)e.set(t.value.panel.id,t.value.element.getBoundingClientRect());return e}_mainAxisSize(e){return Re(e,this._direction)}_mainAxisStart(e){return st(e,this._direction)}_mainAxisCoord(e,t){return on({clientX:e,clientY:t},this._direction)}get _gapMarginProperty(){return this._direction==="vertical"?"margin-top":"margin-left"}_isFromThisStrip(e){return e.viewId===this.accessor.id&&e.groupId===this.group.id}get _localSourceTabId(){return this._animState?nn(this._animState):null}getAverageTabSize(){if(this._tabs.length===0)return 0;let e=0;for(let t of this._tabs)e+=this._mainAxisSize(t.value.element.getBoundingClientRect());return e/this._tabs.length}handlePointerDragMove(e,t){let i=Fe(this._tabsList).elementFromPoint(e,t);if(!(i&&(this._tabsList.contains(i)||this._extendedDropZone&&this._extendedDropZone.contains(i)))){this._pointerInsideTabsList&&(this._pointerInsideTabsList=!1,this.processDragLeave(i));return}this._pointerInsideTabsList=!0,this.processDragOver(e,t)}handlePointerDragEnd(e){var t;if(e&&((t=this._animState)===null||t===void 0?void 0:t.currentInsertionIndex)!=null&&this.shouldCommitPointerRelease(e)){let i=this._animState.sourceTabGroupId;if(i){let n=this._animState.currentInsertionIndex;this._animState=null,this.commitGroupMove(i,n,e.pointerEvent)}else this.commitPointerReorder(e.pointerEvent)}this._pointerInsideTabsList=!1,this.resetDragAnimation()}pointerReleaseOwner(){var e,t;if(((e=(t=this._animState)===null||t===void 0?void 0:t.sourceIndex)!==null&&e!==void 0?e:-1)!==-1)return"own";let i=N();return i?.viewId===this.accessor.id&&i.groupId!==this.group.id&&this.takesOverExternalDrag(i)?"external":null}takesOverExternalDrag(e){var t;return((t=this.accessor.options.theme)===null||t===void 0?void 0:t.tabAnimation)==="smooth"&&!this.group.locked&&(e.panelId!==null||!!e.tabGroupId)}shouldCommitPointerRelease(e){let t=this.pointerReleaseOwner();return t===null||t==="external"&&!(e.dropped&&io(e.pointerEvent)===this._tabsList.ownerDocument)?!1:this.isPointInsideTabsList(e.clientX,e.clientY)}isPointInsideTabsList(e,t){let i=Fe(this._tabsList).elementFromPoint(e,t);return!!i&&this._tabsList.contains(i)}resolveTabDrop(e){let t=e.currentInsertionIndex;if(t===null)return null;let i={id:nn(e),index:e.sourceIndex},n=this.dropAt(t,i,e.targetTabGroupId);return this.isNoOpDrop(n.index,i,n.targetTabGroupId)?null:n}dropAt(e,t,i){let n=ur(e,t.index),o=i===null?void 0:this.group.model.getTabGroups().find(s=>s.id===i);if(!o)return{index:n,targetTabGroupId:i};let r=0;for(let s=0;s<e&&s<this._tabs.length;s++){let a=this._tabs[s].value.panel.id;a!==t.id&&o.panelIds.includes(a)&&r++}return{index:n,targetTabGroupId:i,indexInTabGroup:r}}isNoOpDrop(e,t,i){var n,o;return t.id!==null&&e===t.index&&i===((n=(o=this.group.model.getTabGroupForPanel(t.id))===null||o===void 0?void 0:o.id)!==null&&n!==void 0?n:null)}commitPointerReorder(e){let t=this._animState;if(t?.currentInsertionIndex==null)return;let i=this.resolveTabDrop(t);this._animState=null,this.clearWrapDropIndicator(),this.uncollapseSourceTab(t.sourceTabId),i&&(this.resetTabTransforms(),this.host.fireDrop(C({event:e},i)))}processDragOver(e,t){if(this.accessor.options.disableDnd||(this._dropStaleAnimState(),!this._animState&&!this._initAnimStateForExternalDrag()))return!1;if(this._animState.sourceIndex!==-1){var i;(i=this.group.model.dropTargetContainer)===null||i===void 0||(i=i.model)===null||i===void 0||i.clear()}return this.handleDragOver({clientX:e,clientY:t}),!0}_dropStaleAnimState(){if(!this._animState)return;let e=N();e?.tabGroupId&&!this._isFromThisStrip(e)&&this._animState.sourceTabGroupId!==e.tabGroupId&&(this._animState=null)}_initAnimStateForExternalDrag(){var e;let t=N();if(((e=this.accessor.options.theme)===null||e===void 0?void 0:e.tabAnimation)!=="smooth"&&!t?.tabGroupId||!t||!(t.panelId||t.tabGroupId)||this._isFromThisStrip(t)||this.group.locked)return!1;let i=this.getAverageTabSize();return this._animState=t.tabGroupId?this._makeGroupDragAnimState(t,i):this._makeTabDragAnimState(t,i),!0}_makeGroupDragAnimState(e,t){var i;let n=e.viewId===this.accessor.id?this.accessor.getPanel(e.groupId):void 0,o=n?.model.getTabGroups().find(s=>s.id===e.tabGroupId),r=t*((i=o?.panelIds.length)!==null&&i!==void 0?i:1)+t;return{sourceTabId:"",sourceIndex:-1,tabPositions:this.snapshotTabPositions(),chipSizes:this._tabGroupManager.snapshotChipSizes(),currentInsertionIndex:null,targetTabGroupId:null,sourceTabGroupId:e.tabGroupId,sourceGroupPanelIds:o?new Set(o.panelIds):new Set,sourceChipSize:t,cursorOffsetFromDragStart:r/2,sourceGapSize:r,containerStart:this._mainAxisStart(this._tabsList.getBoundingClientRect())}}_makeTabDragAnimState(e,t){return{sourceTabId:e.panelId,sourceIndex:-1,tabPositions:this.snapshotTabPositions(),chipSizes:this._tabGroupManager.snapshotChipSizes(),currentInsertionIndex:null,targetTabGroupId:null,sourceTabGroupId:null,sourceGroupPanelIds:null,sourceChipSize:0,cursorOffsetFromDragStart:t/2,sourceGapSize:t,containerStart:this._mainAxisStart(this._tabsList.getBoundingClientRect())}}processDragLeave(e){var t;if(this._animState&&!(e&&this._tabsList.contains(e))){if(e&&(!((t=this._extendedDropZone)===null||t===void 0)&&t.contains(e))){this.resetTabTransforms(),this._animState.currentInsertionIndex=null;return}this._voidContainer&&e&&(e===this._voidContainer||this._voidContainer.contains(e))||(this.resetTabTransforms(),this._animState.sourceIndex===-1?(this.clearHeaderAnchorOverlay(),this._animState=null):this._animState.currentInsertionIndex=null)}}clearHeaderAnchorOverlay(){var e;let t=this.group.model.dropTargetContainer,i=t?.renderedOutline;i&&![this._tabsList,this._voidContainer,this._extendedDropZone].some(n=>n?.contains(i))||t==null||(e=t.model)===null||e===void 0||e.clear()}handleDragOver(e){var t,i;if(!this._animState)return;if(this._wrapMode&&!this._animState.sourceTabGroupId){var n;this.handleWrappedDragOver(e.clientX,(n=e.clientY)!==null&&n!==void 0?n:0);return}let o=this._mainAxisCoord(e.clientX,(t=e.clientY)!==null&&t!==void 0?t:0),r=this._walkStrip(),{insertionIndex:s,targetTabGroupId:a}=this._resolveDragOver(o,r);s===this._animState.currentInsertionIndex&&a===this._animState.targetTabGroupId||(this._animState.currentInsertionIndex=s,this._animState.targetTabGroupId=a,((i=this.accessor.options.theme)===null||i===void 0?void 0:i.tabAnimation)==="smooth"&&this.applyDragOverTransforms(!1,r))}_walkStrip(){let e=this._animState,t=[],i=[],n=0;for(let a=0;a<this._tabs.length;a++){var o,r,s;let d=this._tabs[a].value,l=d.panel.id;if(l===this._localSourceTabId||!((o=e.sourceGroupPanelIds)===null||o===void 0)&&o.has(l))continue;let h=this._tabGroupAt(a),c=h?.panelIds[0]===l&&(r=e.chipSizes.get(h.id))!==null&&r!==void 0?r:0,v=this._mainAxisSize((s=e.tabPositions.get(l))!==null&&s!==void 0?s:d.element.getBoundingClientRect());t.push({index:a,start:n,chip:c,size:v}),n+=c+v;let p=i[i.length-1];h&&p?.tabGroup===h?p.last=a:h&&i.push({tabGroup:h,first:a,last:a})}return{stops:t,spans:i,end:n}}_resolveDragOver(e,t){let i=this._animState,n=this._insertionIndex(e,t);if(n===null)return{insertionIndex:null,targetTabGroupId:null};if(i.sourceTabGroupId){let h=t.spans.find(({first:c,last:v})=>n>=c&&n<=v);return{insertionIndex:h?tn(n,h.first,h.last+1):n,targetTabGroupId:null}}let o=i.containerStart+this._offsetAt(t,n),{prev:r,next:s}=this._slotNeighbours(n,this._localSourceTabId),a=(h,c)=>{var v;let p=h.collapsed&&c===s&&s!==n?.5:1,g=(v=i.chipSizes.get(h.id))!==null&&v!==void 0?v:0;return e>=o+g*p},d=this.tabGroupAtSlot(n,{id:this._localSourceTabId,index:i.sourceIndex},a),l=this._tabGroupAt(s);return{insertionIndex:s!==n&&l&&l.id===d&&this._tabGroupAt(r)!==l?s:n,targetTabGroupId:d}}_insertionIndex(e,t){let i=this._animState,n=e-i.cursorOffsetFromDragStart-i.containerStart,o=null;for(let s of t.stops){var r;if(s.start+s.chip+s.size/2<=n){o=s.index+1;continue}(r=o)!==null&&r!==void 0||(o=s.index);break}return o}_offsetAt(e,t){var i,n;return(i=(n=e.stops.find(o=>o.index>=t))===null||n===void 0?void 0:n.start)!==null&&i!==void 0?i:e.end}handleWrappedDragOver(e,t){if(!this._animState)return;let i=this.computeWrappedInsertionIndex(e,t),n=this._wrappedTargetTabGroup(i,e,t);i===this._animState.currentInsertionIndex&&n===this._animState.targetTabGroupId||(this._animState.currentInsertionIndex=i,this._animState.targetTabGroupId=n,this.updateWrapDropIndicator(i))}_wrappedTargetTabGroup(e,t,i){return this.tabGroupAtSlot(e,{id:this._localSourceTabId,index:this._animState.sourceIndex},(n,o)=>this._pastChip(n,o,t,i))}tabGroupAtSlot(e,t,i){if(this._tabGroupManager.chipRenderers.size===0)return null;let{prev:n,next:o}=this._slotNeighbours(e,t.id),r=this._tabGroupAt(o);if(r&&(r===this._tabGroupAt(n)||i(r,o)))return r.id;let s=this._tabGroupAt(t.index);return!s||e!==t.index&&e!==t.index+1?null:s.panelIds[0]!==t.id||i(s,t.index)?s.id:null}_slotNeighbours(e,t){let i=r=>this._tabs[r].value.panel.id===t,n=e-1;for(;n>=0&&i(n);)n--;let o=e;for(;o<this._tabs.length&&i(o);)o++;return{prev:n,next:o}}_tabGroupAt(e){if(!(e<0||e>=this._tabs.length||this._tabGroupManager.chipRenderers.size===0))return this.group.model.getTabGroupForPanel(this._tabs[e].value.panel.id)}_pastChip(e,t,i,n){var o;let r=this._direction==="vertical",s=r?i:n,a=r?n:i,d=this._tabs[t].value.element.getBoundingClientRect(),l=r?d.left:d.top,h=r?d.right:d.bottom;if(s<l||s>h)return!1;let c=(o=this._tabGroupManager.chipRenderers.get(e.id))===null||o===void 0?void 0:o.chip.element.getBoundingClientRect();if(!c)return!0;let[v,p]=r?[c.left,c.right]:[c.top,c.bottom];return p<=l||v>=h?!0:a>=(r?c.bottom:c.right)}computeWrappedInsertionIndex(e,t){var i;let n=this._direction==="vertical",o=this._wrappedDragEntries();if(o.length===0)return this._tabs.length;let r=n?e:t,s=n?t:e,a=p=>n?p.left:p.top,d=p=>n?p.right:p.bottom,l=p=>n?p.top:p.left,h=p=>n?p.height:p.width,c=this._bucketWrappedLines(o,a,d),v=[...((i=c.find(p=>r>=p.start&&r<=p.end))!==null&&i!==void 0?i:this._nearestWrappedLine(c,r)).items].sort((p,g)=>l(p.rect)-l(g.rect));for(let p of v)if(s<l(p.rect)+h(p.rect)/2)return p.index;return v[v.length-1].index+1}_wrappedDragEntries(){var e;let t=this._localSourceTabId,i=(e=this._animState)===null||e===void 0?void 0:e.sourceGroupPanelIds,n=[];for(let o=0;o<this._tabs.length;o++){let r=this._tabs[o].value;r.panel.id!==t&&(i?.has(r.panel.id)||n.push({index:o,rect:r.element.getBoundingClientRect()}))}return n}_bucketWrappedLines(e,t,i){let n=[];for(let o of e){let r=t(o.rect),s=n.find(a=>Math.abs(a.start-r)<=2);s?(s.items.push(o),s.end=Math.max(s.end,i(o.rect))):n.push({start:r,end:i(o.rect),items:[o]})}return n.sort((o,r)=>o.start-r.start),n}_nearestWrappedLine(e,t){let i=n=>t<n.start?n.start-t:t-n.end;return e.reduce((n,o)=>i(o)<i(n)?o:n,e[0])}updateWrapDropIndicator(e){this.clearWrapDropIndicator();let t=this._tabs.length;if(t===0)return;let i=this._localSourceTabId;if(e<t){let n=this._tabs[e].value.element;if(this._tabs[e].value.panel.id===i)return;n.classList.add("dv-tab--reorder-before"),this._wrapIndicatorEl=n}else{let n=this._tabs[t-1].value.element;n.classList.add("dv-tab--reorder-after"),this._wrapIndicatorEl=n}}clearWrapDropIndicator(){var e;(e=this._wrapIndicatorEl)===null||e===void 0||e.classList.remove("dv-tab--reorder-before","dv-tab--reorder-after"),this._wrapIndicatorEl=null}_removeClassInstantlyBatch(e,t){let i=[];for(let n of e)n.classList.contains(t)&&(n.style.transition="none",x(n,t,!1),i.push(n));if(i.length>0){ke(i[0]);for(let n of i)n.style.removeProperty("transition")}}uncollapseSourceTab(e){let t=this._tabMap.get(e);t&&this._removeClassInstantlyBatch([t.value.element],"dv-tab--dragging")}applyDragOverTransforms(e=!1,t){var i;if(this._wrapMode)return;if(((i=this._animState)===null||i===void 0?void 0:i.currentInsertionIndex)==null){this.resetTabTransforms();return}if(this._pendingCollapse)return;let n=this._animState.currentInsertionIndex,o=this._computeGapSize(),r=this._computeChipToShift(n,t??this._walkStrip());this._applyGapMargins(n,o,r,e)}_computeGapSize(){let e=this._animState;if(e.sourceTabGroupId&&e.sourceGroupPanelIds)return e.sourceGapSize;let t=this._localSourceTabId,i=t===null?void 0:e.tabPositions.get(t);return i?this._mainAxisSize(i):this.getAverageTabSize()}_computeChipToShift(e,{stops:t,spans:i}){var n,o,r,s;let a=this._animState,d=t.find(h=>h.index>=e),l=(n=i.find(h=>h.first===d?.index))===null||n===void 0?void 0:n.tabGroup;return!l||l.panelIds.includes((o=this._localSourceTabId)!==null&&o!==void 0?o:"")||a.targetTabGroupId!==null&&!(a.targetTabGroupId===l.id&&l.collapsed)?null:(r=(s=this._tabGroupManager.chipRenderers.get(l.id))===null||s===void 0?void 0:s.chip.element)!==null&&r!==void 0?r:null}_applyGapMargins(e,t,i,n){let o=this._animState,r=o.sourceGroupPanelIds,s=!1;for(let[a,d]of this._tabGroupManager.chipRenderers)a!==o.sourceTabGroupId&&this._clearMargin(d.chip.element,n);i&&(this._setMargin(i,`${t}px`,n),s=!0);for(let a=0;a<this._tabs.length;a++){let d=this._tabs[a].value;d.panel.id!==o.sourceTabId&&(r?.has(d.panel.id)||(!s&&a>=e?(this._setMargin(d.element,`${t}px`,n),s=!0):this._clearMargin(d.element,n)))}this._tabGroupManager.trackUnderlines()}_shiftingClass(e){return e.classList.contains("dv-tab-group-chip")?"dv-tab-group-chip--shifting":"dv-tab--shifting"}_setMargin(e,t,i){let n=this._gapMarginProperty;i?(e.style.transition="none",e.style.setProperty(n,t),ke(e),e.style.removeProperty("transition")):e.style.setProperty(n,t),x(e,this._shiftingClass(e),!0)}_clearMargin(e,t){let i=this._shiftingClass(e),n=this._gapMarginProperty,o=this._pendingMarginCleanups.get(e);if(o&&o(),t||!e.style.getPropertyValue(n))e.style.removeProperty(n),x(e,i,!1);else{e.style.setProperty(n,"0px"),x(e,i,!0);let r=()=>{e.style.removeProperty(n),x(e,i,!1),e.removeEventListener("transitionend",r),clearTimeout(s),this._pendingMarginCleanups.delete(e)},s=setTimeout(r,300);this._pendingMarginCleanups.set(e,r),e.addEventListener("transitionend",r)}}resetTabTransforms(){this.clearWrapDropIndicator();for(let[,e]of this._pendingMarginCleanups)e();this._pendingMarginCleanups.clear();for(let e of this._tabs)e.value.element.style.removeProperty("margin-left"),e.value.element.style.removeProperty("margin-right"),e.value.element.style.removeProperty("margin-top"),e.value.element.style.removeProperty("margin-bottom"),e.value.element.style.removeProperty("transform"),x(e.value.element,"dv-tab--shifting",!1);for(let[,e]of this._tabGroupManager.chipRenderers)e.chip.element.style.removeProperty("margin-left"),e.chip.element.style.removeProperty("margin-top"),x(e.chip.element,"dv-tab-group-chip--shifting",!1);this._tabGroupManager.positionUnderlines()}commitGroupMove(e,t,i){let n=N();this._tabGroupManager.disposeChipDrag(e),this._tabGroupManager.clearChipDropOverlays();let o=this.group.model.getTabGroups().some(a=>a.id===e);if(!o&&!n||!this.group.model.confirmTabGroupDrop(i,t,n)){this._clearGroupDragClasses(e),this.resetTabTransforms();return}if(o){var r;if(((r=this.accessor.options.theme)===null||r===void 0?void 0:r.tabAnimation)==="smooth"){this._clearGroupDragClasses(e);let a=this.snapshotTabPositions();this.resetTabTransforms(),this.group.model.moveTabGroup(e,t),this.runFlipAnimation(a,"",!1)}else this._tabGroupManager.skipNextCollapseAnimation=!0,this.group.model.moveTabGroup(e,t)}else if(n){var s;this.resetTabTransforms(),this.accessor.moveGroupOrPanel({from:{groupId:n.groupId,tabGroupId:(s=n.tabGroupId)!==null&&s!==void 0?s:e},to:{group:this.group,position:"center",index:t}})}}_clearGroupDragClasses(e){let t=this._tabGroupManager.chipRenderers.get(e);t&&this._removeClassInstantlyBatch([t.chip.element],"dv-tab-group-chip--dragging"),this._removeClassInstantlyBatch(this._tabs.map(n=>n.value.element),"dv-tab--dragging");let i=this._tabGroupManager.groupUnderlines.get(e);i&&i.style.removeProperty("display"),this._tabGroupManager.skipNextCollapseAnimation=!0}resetDragAnimation(){if(this._pendingCollapse=!1,this._animState){this.resetTabTransforms(),this._animState.sourceTabGroupId?this._clearGroupDragClasses(this._animState.sourceTabGroupId):this._removeClassInstantlyBatch(this._tabs.map(e=>e.value.element),"dv-tab--dragging"),this._animState=null;for(let[,e]of this._tabGroupManager.groupUnderlines)e.style.removeProperty("display")}}runFlipAnimation(e,t,i=!1,n){if(this._wrapMode)return;let o=!1;for(let r=0;r<this._tabs.length;r++)this._applyFlipTransform(this._tabs[r],r,t,i,e,n)&&(o=!0);o&&this._scheduleFlipReset()}_applyFlipTransform(e,t,i,n,o,r){let s=this._direction==="vertical",a=e.value.panel.id;if(a===i){if(!n)return!1;let c=e.value.element.getBoundingClientRect();return e.value.element.style.transform=s?`translateY(${c.height}px)`:`translateX(${c.width}px)`,x(e.value.element,"dv-tab--shifting",!0),!0}if(r!==void 0&&(t<r.from||t>r.to))return!1;let d=o.get(a);if(!d)return!1;let l=e.value.element.getBoundingClientRect(),h=s?d.top-l.top:d.left-l.left;return Math.abs(h)<1?!1:(e.value.element.style.transform=s?`translateY(${h}px)`:`translateX(${h}px)`,x(e.value.element,"dv-tab--shifting",!0),!0)}_scheduleFlipReset(){requestAnimationFrame(()=>{var e;for(let n of this._tabs)n.value.element.style.transform&&(n.value.element.style.transform="");this._tabGroupManager.trackUnderlines(),(e=this._flipTransitionCleanup)===null||e===void 0||e.call(this);let t=n=>{if(n.propertyName==="transform"){i();for(let o of this._tabs)x(o.value.element,"dv-tab--shifting",!1);this._tabGroupManager.positionUnderlines()}},i=()=>{this._tabsList.removeEventListener("transitionend",t),this._flipTransitionCleanup=null};this._flipTransitionCleanup=i,this._tabsList.addEventListener("transitionend",t)})}},mr=class extends P{get _animState(){return this._reorder.animState}get tabItems(){return this._tabs}get tabMap(){return this._tabMap}get tabsList(){return this._tabsList}get groupPanel(){return this.group}get component(){return this.accessor}get tabGroupManager(){return this._tabGroupManager}fireDrop(e){this._onDrop.fire(e)}setOverflowExclude(e){this._overflowExclude=e,this.refreshOverflow()}_isExcludedFromOverflow(e){var t;return!!(!((t=e.panel.api)===null||t===void 0)&&t.isPinned)||this._overflowExclude(e.panel.id)}setForcedOverflow(e){this._forcedOverflow=e,this.refreshOverflow()}refreshOverflow(){this._showTabsOverflowControl&&this.toggleDropdown({reset:!1}),this._applyPinnedSticky()}setPinnedSticky(e){this._pinnedSticky!==e&&(this._pinnedSticky=e,this._applyPinnedSticky())}_applyPinnedSticky(){let e=this._pinnedSticky?this._tabs.filter(i=>this._isExcludedFromOverflow(i.value)):[];if(e.length===0&&!this._hasPinnedStickyStyling)return;for(let i of this._tabs){let n=i.value.element;n.classList.contains("dv-tab--pinned-sticky")&&(n.classList.remove("dv-tab--pinned-sticky"),n.style.removeProperty("--dv-pinned-sticky-left"))}if(e.length===0){this._hasPinnedStickyStyling=!1;return}let t=e.map(i=>i.value.element.offsetLeft);e.forEach((i,n)=>{let o=i.value.element;o.classList.add("dv-tab--pinned-sticky"),o.style.setProperty("--dv-pinned-sticky-left",`${t[n]}px`)}),this._hasPinnedStickyStyling=!0}get showTabsOverflowControl(){return this._showTabsOverflowControl}set showTabsOverflowControl(e){if(this._showTabsOverflowControl!=e)if(this._showTabsOverflowControl=e,e){let t=new jn(this._tabsList);this._observerDisposable.value=new P(t,t.onDidChange(i=>{let n=i.hasScrollX||i.hasScrollY;this.toggleDropdown({reset:!n}),this._applyPinnedSticky(),this._tabGroupManager.groupUnderlines.size>0&&this._tabGroupManager.positionUnderlines()}),z(this._tabsList,"scroll",()=>{this.toggleDropdown({reset:!1}),this._applyPinnedSticky(),this._tabGroupManager.groupUnderlines.size>0&&this._tabGroupManager.positionUnderlines()}))}else this._observerDisposable.value=O.NONE}get element(){return this._element}get tabsListElement(){return this._tabsList}set voidContainer(e){var t;(t=this._voidContainerListeners)===null||t===void 0||t.dispose(),this._voidContainerListeners=null,this._reorder.voidContainerElement=e,e&&(this._voidContainerListeners=new P(z(e,"dragover",i=>{this._animState&&i.preventDefault()}),z(e,"drop",i=>{var n;!((n=this._animState)===null||n===void 0)&&n.sourceTabGroupId&&this._animState.currentInsertionIndex!==null&&(i.preventDefault(),i.stopPropagation(),this.handleVoidDrop(i))})))}handleVoidDrop(e){var t,i;if(!(!((t=this._animState)===null||t===void 0)&&t.sourceTabGroupId))return!1;let n=this._animState.sourceTabGroupId,o=(i=this._animState.currentInsertionIndex)!==null&&i!==void 0?i:this._tabs.length;return this._reorder.take(),this._commitGroupMove(n,o,e),!0}get panels(){return this._tabs.map(e=>e.value.panel.id)}get size(){return this._tabs.length}get tabs(){return this._tabs.map(e=>e.value)}get direction(){return this._direction}set direction(e){if(this._direction!==e){this._direction=e,this._tabsList.setAttribute("aria-orientation",e==="vertical"?"vertical":"horizontal"),this._scrollbar&&(this._scrollbar.orientation=e),re(this._tabsList,"dv-horizontal","dv-vertical"),e==="vertical"?se(this._tabsList,"dv-tabs-container-vertical","dv-vertical"):(re(this._tabsList,"dv-tabs-container-vertical"),se(this._tabsList,"dv-horizontal"));for(let t of this._tabs)t.value.setDirection(e);this._tabGroupManager.updateDirection()}}constructor(e,t,i){super(),this.group=e,this.accessor=t,this._observerDisposable=new B,this._pointerActivation=new B,this._scrollbar=null,this._tabs=[],this._overflowRefreshPending=!1,this._tabMap=new Map,this.selectedIndex=-1,this._showTabsOverflowControl=!1,this._overflowExclude=()=>!1,this._forcedOverflow=()=>!1,this._pinnedSticky=!1,this._hasPinnedStickyStyling=!1,this._direction="horizontal",this._voidContainerListeners=null,this._onTabDragStart=new m,this.onTabDragStart=this._onTabDragStart.event,this._onDrop=new m,this.onDrop=this._onDrop.event,this._onWillShowOverlay=new m,this.onWillShowOverlay=this._onWillShowOverlay.event,this._onOverflowTabsChange=new m,this.onOverflowTabsChange=this._onOverflowTabsChange.event,this._tabsList=document.createElement("div"),this._tabsList.className="dv-tabs-container",this._tabsList.setAttribute("role","tablist"),this._tabsList.setAttribute("aria-orientation",this._direction==="vertical"?"vertical":"horizontal"),this.showTabsOverflowControl=i.showTabsOverflowControl,t.options.scrollbars==="native"?this._element=this._tabsList:(this._scrollbar=new Ki(this._tabsList),this._scrollbar.orientation=this.direction,this._element=this._scrollbar.element,this.addDisposables(this._scrollbar)),this._tabGroupManager=new vr({group:this.group,accessor:this.accessor,tabsList:this._tabsList,getTabs:()=>this._tabs,getTabMap:()=>this._tabMap,getDirection:()=>this._direction},{onChipContextMenu:(o,r)=>{var s;(s=this.accessor.contextMenuService)===null||s===void 0||s.showForChip(o,this.group,r)},onChipDragStart:(o,r,s)=>{this._handleChipDragStart(o,r,s)},onChipDragEnd:()=>{this._reorder.resetDragAnimation()},onChipDrop:(o,r)=>{this._handleChipDrop(o,r)}}),this._reorder=new gr(this);let n=ie.createDropTarget(this._tabsList,{acceptedTargetZones:["center"],canDisplayOverlay:()=>!1,isHitTestTransparent:()=>this._reorder.pointerReleaseOwner()===null});this.addDisposables(n,this._onOverflowTabsChange,this._observerDisposable,this._pointerActivation,this._onWillShowOverlay,this._onDrop,this._onTabDragStart,this._reorder,qe.getInstance().onDragEnd(o=>{this._reorder.handlePointerDragEnd(o)}),qe.getInstance().onDragMove(o=>{this._reorder.handlePointerDragMove(o.clientX,o.clientY)}),z(this.element,"pointerdown",o=>{o.defaultPrevented||o.button===0&&this.accessor.doSetGroupActive(this.group)}),z(this._tabsList,"wheel",o=>{let r=this._direction==="vertical",s=r?o.deltaY||o.deltaX:o.deltaX||o.deltaY;if(s===0)return;let a=r?this._tabsList.scrollHeight-this._tabsList.clientHeight:this._tabsList.scrollWidth-this._tabsList.clientWidth;if(a<=0)return;let d=r?this._tabsList.scrollTop:this._tabsList.scrollLeft;s<0&&d<=0||s>0&&d>=a||(o.preventDefault(),o.stopPropagation(),r?this._tabsList.scrollTop=d+s:this._tabsList.scrollLeft=d+s)},{passive:!1}),z(this._tabsList,"keydown",o=>{this._onKeyDown(o)}),z(this._tabsList,"dragover",o=>{this._reorder.processDragOver(o.clientX,o.clientY)&&o.preventDefault()},!0),z(this._tabsList,"dragleave",o=>{this._reorder.processDragLeave(o.relatedTarget)},!0),z(this._tabsList,"dragend",()=>{this._reorder.resetDragAnimation()}),z(this._tabsList,"drop",o=>{var r,s,a;if(((r=this._animState)===null||r===void 0?void 0:r.currentInsertionIndex)==null||((s=this.accessor.options.theme)===null||s===void 0?void 0:s.tabAnimation)!=="smooth"&&!this._animState.sourceTabGroupId)return;o.stopPropagation(),o.preventDefault(),(a=this.group.model.dropTargetContainer)===null||a===void 0||(a=a.model)===null||a===void 0||a.clear();let d=this._reorder.take();if(!d)return;if(d.sourceTabGroupId){this._commitGroupMove(d.sourceTabGroupId,d.currentInsertionIndex,o);return}let l=this._reorder.resolveTabDrop(d);if(this._reorder.uncollapseSourceTab(d.sourceTabId),!l){this.resetTabTransforms();return}let h=d.sourceIndex,c=this.snapshotTabPositions();this.resetTabTransforms(),this._onDrop.fire(C({event:o},l)),this.runFlipAnimation(c,d.sourceTabId,h===-1,{from:Math.min(h,l.index),to:Math.max(h,l.index)})},!0),O.from(()=>{var o;(o=this._voidContainerListeners)===null||o===void 0||o.dispose(),this._reorder.resetDragAnimation(),this._tabGroupManager.disposeAll();for(let{value:r,disposable:s}of this._tabs)s.dispose(),r.dispose();this._tabs=[],this._tabMap.clear()}))}indexOf(e){return this._tabs.findIndex(t=>t.value.panel.id===e)}getTabId(e){var t;return(t=this._tabMap.get(e))===null||t===void 0?void 0:t.value.element.id}getPanelForTab(e){for(let{value:t}of this._tabs)if(t.element===e||t.element.contains(e))return t.panel}isActive(e){return this.selectedIndex>-1&&this._tabs[this.selectedIndex].value===e}_onKeyDown(e){let t=this._tabs.findIndex(s=>s.value.element===e.target);if(t===-1)return;let i=this._direction==="vertical",n=i?"ArrowDown":"ArrowRight",o=i?"ArrowUp":"ArrowLeft",r=this._tabs.length-1;switch(e.key){case n:e.preventDefault(),this._focusTab(Math.min(t+1,r));break;case o:e.preventDefault(),this._focusTab(Math.max(t-1,0));break;case"Home":e.preventDefault(),this._focusTab(0);break;case"End":e.preventDefault(),this._focusTab(r);break;case"Enter":case" ":e.preventDefault(),this.accessor.withOrigin("user",()=>this._tabs[t].value.panel.api.setActive());break;case"Delete":case"Backspace":e.preventDefault(),this._closeTab(t);break}}_closeTab(e){var t,i,n,o,r;let s=(t=this._tabs[e])===null||t===void 0?void 0:t.value;if(!s)return;let a=(i=(n=(o=this._tabs[e+1])===null||o===void 0?void 0:o.value)!==null&&n!==void 0?n:(r=this._tabs[e-1])===null||r===void 0?void 0:r.value)===null||i===void 0?void 0:i.panel.id;if(s.panel.api.close(),a!==void 0){let d=this._tabs.findIndex(l=>l.value.panel.id===a);d>-1&&this._focusTab(d)}}_focusTab(e){for(let t=0;t<this._tabs.length;t++)this._tabs[t].value.element.tabIndex=t===e?0:-1;this._tabs[e].value.element.focus()}focusActiveTab(){var e;if(this._tabs.length===0)return;let t=(e=this.group.activePanel)===null||e===void 0?void 0:e.id,i=t?this._tabs.findIndex(n=>n.value.panel.id===t):-1;this._focusTab(i>-1?i:0)}setActivePanel(e){let t=this._direction==="vertical";for(let i of this._tabs){let n=e?.id===i.value.panel.id;i.value.setActive(n),n&&this._scrollTabIntoView(i.value.element,t)}this._tabGroupManager.groupUnderlines.size>0&&this._tabGroupManager.positionUnderlines()}_scrollTabIntoView(e,t){let i=e.parentElement;if(!i)return;let n=t?e.offsetTop:e.offsetLeft,o=t?e.offsetHeight:e.offsetWidth,r=t?i.scrollTop:i.scrollLeft,s=t?i.clientHeight:i.clientWidth;(n<r||n+o>r+s)&&(t?i.scrollTop=n:i.scrollLeft=n)}_activateOnPointerDown(e){if(!ne(this.accessor.options).html5){this.group.model.openPanel(e);return}let t=requestAnimationFrame(()=>{this._tabMap.has(e.id)&&this.group.model.openPanel(e)});this._pointerActivation.value={dispose:()=>cancelAnimationFrame(t)}}openPanel(e,t=this._tabs.length){if(this._tabMap.has(e.id))return;let i=new Xi(e,this.accessor,this.group);i.setContent(e.view.tab),this._direction!=="horizontal"&&i.setDirection(this._direction);let n={value:i,disposable:new P(i.onDragStart(o=>{var r;let s=o.defaultPrevented;if(this._onTabDragStart.fire({nativeEvent:o,panel:e}),!(o.defaultPrevented&&!s)&&((r=this.accessor.options.theme)===null||r===void 0?void 0:r.tabAnimation)==="smooth"){let a=Re(i.element.getBoundingClientRect(),this._direction),d=this._tabs.findIndex(l=>l.value===i);this._reorder.beginDrag({sourceTabId:e.id,sourceIndex:d,tabPositions:this.snapshotTabPositions(),chipSizes:this._tabGroupManager.snapshotChipSizes(),currentInsertionIndex:null,targetTabGroupId:null,sourceTabGroupId:null,sourceGroupPanelIds:null,sourceChipSize:0,cursorOffsetFromDragStart:a/2,sourceGapSize:a,containerStart:st(this._tabsList.getBoundingClientRect(),this._direction)},!0),requestAnimationFrame(()=>{this._reorder.settleCollapse(d)&&(this._tabsList.classList.contains("dv-tabs-container--wrap")||(i.element.style.transition="none",x(i.element,"dv-tab--dragging",!0),ke(i.element)),this.applyDragOverTransforms(!0),i.element.style.removeProperty("transition"))})}}),i.onTabClick(o=>{o.defaultPrevented||this.group.api.location.type==="edge"&&(this.group.activePanel===e?this.group.api.isCollapsed()?this.group.api.expand():this.group.api.collapse():(this.group.model.openPanel(e),this.group.api.isCollapsed()&&this.group.api.expand()))}),i.onPointerDown(o=>{if(o.defaultPrevented)return;let r=!this.accessor.options.disableFloatingGroups,s=this.group.api.location.type==="floating"&&this.size===1;if(r&&!s&&o.shiftKey){o.preventDefault();let a=this.accessor.getGroupPanel(i.panel.id),{top:d,left:l}=i.element.getBoundingClientRect(),{top:h,left:c}=this.accessor.element.getBoundingClientRect();this.accessor.addFloatingGroup(a,{x:l-c,y:d-h,inDragMode:!0});return}o.button===0&&this.group.api.location.type!=="edge"&&this.group.activePanel!==e&&this._activateOnPointerDown(e)}),i.onDrop(o=>{var r;let s=this._reorder.take(),a=this._tabs.findIndex(c=>c.value===i);if(!s){let c=this._resolveDropOnTab(a,o.position);this._onDrop.fire(C({event:o.nativeEvent},c));return}if(s.sourceTabGroupId){var d;this._commitGroupMove(s.sourceTabGroupId,(d=s.currentInsertionIndex)!==null&&d!==void 0?d:this._slotOnTab(a,o.position),o.nativeEvent);return}let l=s.currentInsertionIndex===null?this._resolveDropOnTab(a,o.position):this._reorder.resolveTabDrop(s);if(this._reorder.uncollapseSourceTab(s.sourceTabId),!l){this.resetTabTransforms();return}let h=this.snapshotTabPositions();if(this.resetTabTransforms(),this._onDrop.fire(C({event:o.nativeEvent},l)),((r=this.accessor.options.theme)===null||r===void 0?void 0:r.tabAnimation)==="smooth"){let{sourceIndex:c}=s;this.runFlipAnimation(h,s.sourceTabId,c===-1,c===-1?void 0:{from:Math.min(c,l.index),to:Math.max(c,l.index)})}}),i.onWillShowOverlay(o=>{this._onWillShowOverlay.fire(new Te(o,{kind:"tab",panel:this.group.activePanel,api:this.accessor.api,group:this.group,getData:N}))}))};this.addTab(n,t),this._scheduleOverflowRefresh(),this._tabGroupManager.render(),this._reorder.remeasure()}reorder(e){let t=e.map(s=>this._tabMap.get(s)).filter(s=>s!==void 0);if(t.length!==this._tabs.length)return;let i=new Map(this._tabs.map((s,a)=>[s,a])),n=bo(t,s=>i.get(s));if(n.size===t.length)return;let o=this._tabsList.ownerDocument.activeElement,r;for(let s=t.length-1;s>=0;s--){let a=t[s];if(n.has(a))continue;o&&a.value.element.contains(o)&&(r=o);let d=s+1<t.length?t[s+1].value.element:null;this._tabsList.insertBefore(a.value.element,d)}this._tabs=t,r?.focus(),this._tabGroupManager.render(),this._scheduleOverflowRefresh(),this._reorder.remeasure()}delete(e){var t;let i=this.indexOf(e);if(i===-1)return;((t=this._animState)===null||t===void 0?void 0:t.sourceTabId)===e&&(this.resetTabTransforms(),this._reorder.take()),this._tabGroupManager.cleanupTransition(e);let{value:n,disposable:o}=this._tabs.splice(i,1)[0];this._tabMap.delete(e),o.dispose(),n.dispose(),n.element.remove(),this._scheduleOverflowRefresh(),this._reorder.remeasure()}addTab(e,t=this._tabs.length){if(t<0||t>this._tabs.length)throw new Error("invalid location");let i=t<this._tabs.length?this._tabs[t].value.element:null;this._tabsList.insertBefore(e.value.element,i),this._tabs=[...this._tabs.slice(0,t),e,...this._tabs.slice(t)],this._tabMap.set(e.value.panel.id,e),this.selectedIndex<0&&(this.selectedIndex=t)}_scheduleOverflowRefresh(){this._overflowRefreshPending||!this._showTabsOverflowControl||(this._overflowRefreshPending=!0,queueMicrotask(()=>{if(this._overflowRefreshPending=!1,this.isDisposed||!this._showTabsOverflowControl)return;let e=this._tabsList,t=e.scrollWidth>e.clientWidth||e.scrollHeight>e.clientHeight;this.toggleDropdown({reset:!t}),this._applyPinnedSticky()}))}toggleDropdown(e){let t=this._tabs.some(s=>!this._isExcludedFromOverflow(s.value)&&this._forcedOverflow(s.value.panel.id));if(e.reset&&!t){this._onOverflowTabsChange.fire({tabs:[],tabGroups:[],pinnedTabs:[],reset:!0});return}let i=this._tabs.filter(s=>!this._isExcludedFromOverflow(s.value)&&(this._forcedOverflow(s.value.panel.id)||!e.reset&&!xt(s.value.element,this._tabsList))).map(s=>s.value.panel.id),n=e.reset?[]:this._tabs.filter(s=>this._isExcludedFromOverflow(s.value)&&s.value.element.getBoundingClientRect().width>0&&!xt(s.value.element,this._tabsList)).map(s=>s.value.panel.id),o=new Set(i),r=[];for(let s of this.group.model.getTabGroups()){let a=this._tabGroupManager.chipRenderers.get(s.id),d=a&&!xt(a.chip.element,this._tabsList),l=s.panelIds.length>0&&s.panelIds.every(h=>o.has(h));if((d||l)&&(r.push(s.id),s.collapsed))for(let h of s.panelIds)o.has(h)||(o.add(h),i.push(h))}this._onOverflowTabsChange.fire({tabs:i,tabGroups:r,pinnedTabs:n,reset:!1})}updateDragAndDropState(){for(let e of this._tabs)e.value.updateDragAndDropState();this._tabGroupManager.updateDragAndDropState()}updateTabGroups(){this._tabGroupManager.update()}refreshTabGroupAccent(){this._tabGroupManager.refreshAccents()}_handleChipDragStart(e,t,i){var n;let o=e.panelIds[0],r=o?this._tabs.findIndex(h=>h.value.panel.id===o):-1,s=t.element.getBoundingClientRect(),a=Re(s,this._direction);for(let h of e.panelIds){let c=this._tabMap.get(h);c&&(a+=Re(c.value.element.getBoundingClientRect(),this._direction))}let d=((n=this.accessor.options.theme)===null||n===void 0?void 0:n.tabAnimation)==="smooth";if(this._reorder.beginDrag({sourceTabId:"",sourceIndex:r,tabPositions:this.snapshotTabPositions(),chipSizes:this._tabGroupManager.snapshotChipSizes(),currentInsertionIndex:null,targetTabGroupId:null,sourceTabGroupId:e.id,sourceGroupPanelIds:new Set(e.panelIds),sourceChipSize:Re(s,this._direction),cursorOffsetFromDragStart:on(i,this._direction)-st(s,this._direction),sourceGapSize:a,containerStart:st(this._tabsList.getBoundingClientRect(),this._direction)},d),!d)return;let l=new Set(e.panelIds);requestAnimationFrame(()=>{if(!this._reorder.settleCollapse(r))return;for(let v of this._tabs)l.has(v.value.panel.id)&&(v.value.element.style.transition="none",x(v.value.element,"dv-tab--dragging",!0));let h=this._tabGroupManager.chipRenderers.get(e.id);h&&(h.chip.element.style.transition="none",x(h.chip.element,"dv-tab-group-chip--dragging",!0)),ke(this._tabsList);let c=this._tabGroupManager.groupUnderlines.get(e.id);c&&(c.style.display="none"),this.applyDragOverTransforms(!0);for(let v of this._tabs)l.has(v.value.panel.id)&&v.value.element.style.removeProperty("transition");h&&h.chip.element.style.removeProperty("transition")})}_slotOnTab(e,t){return t===(this._direction==="vertical"?"bottom":"right")?e+1:e}_resolveDropOnTab(e,t){let i=this._slotOnTab(e,t),n=this._source(this._localSourceIndex(N()));return this._reorder.dropAt(i,n,this._reorder.tabGroupAtSlot(i,n,(o,r)=>r===e))}_localSourceIndex(e){return!e?.panelId||e.viewId!==this.accessor.id||e.groupId!==this.group.id?-1:this._tabs.findIndex(t=>t.value.panel.id===e.panelId)}_source(e){return{id:e===-1?null:this._tabs[e].value.panel.id,index:e}}_handleChipDrop(e,t){let i=e.panelIds[0];if(!i)return;let n=this._tabs.findIndex(d=>d.value.panel.id===i);if(n===-1)return;let o=N();if(o?.tabGroupId){var r;let d=this._reorder.take();this._commitGroupMove(o.tabGroupId,(r=d?.currentInsertionIndex)!==null&&r!==void 0?r:n,t.nativeEvent);return}let s=this._source(this._localSourceIndex(o)),a=this._reorder.dropAt(n,s,this._reorder.tabGroupAtSlot(n,s,d=>d.id!==e.id));this._reorder.isNoOpDrop(a.index,s,a.targetTabGroupId)||this._onDrop.fire(C({event:t.nativeEvent},a))}setExtendedDropZone(e){this._reorder.setExtendedDropZone(e)}setExternalInsertionIndex(e){this._reorder.setExternalInsertionIndex(e)}clearExternalAnimState(){this._reorder.clearExternalAnimState()}snapshotTabPositions(){return this._reorder.snapshotTabPositions()}handleDragOver(e){this._reorder.handleDragOver(e)}applyDragOverTransforms(e=!1){this._reorder.applyDragOverTransforms(e)}resetTabTransforms(){this._reorder.resetTabTransforms()}_commitGroupMove(e,t,i){this._reorder.commitGroupMove(e,t,i)}runFlipAnimation(e,t,i=!1,n){this._reorder.runFlipAnimation(e,t,i,n)}};function br(){let e=document.createElement("div");e.className="dv-tabs-overflow-dropdown-default";let t=document.createElement("span");t.textContent="";let i=Ji();return e.appendChild(i),e.appendChild(t),{element:e,update:n=>{t.textContent=`${n.tabs}`}}}var fr=class extends P{get onTabDragStart(){return this.tabs.onTabDragStart}get panels(){return this.tabs.panels}get size(){return this.tabs.size}get hidden(){return this._hidden}set hidden(e){this._hidden=e,this.element.style.display=e?"none":""}get direction(){return this._direction}set direction(e){this._direction=e,e==="vertical"?(se(this._element,"dv-groupview-header-vertical"),se(this.rightActionsContainer,"dv-right-actions-container-vertical"),this.tabs.direction=e):(re(this._element,"dv-groupview-header-vertical"),re(this.rightActionsContainer,"dv-right-actions-container-vertical"),this.tabs.direction=e)}get element(){return this._element}get tabsListElement(){return this.tabs.tabsListElement}constructor(e,t){super(),this.accessor=e,this.group=t,this._hidden=!1,this._direction="horizontal",this._dropIndexResolver=(i,n)=>n,this._pinnedRow=void 0,this.dropdownPart=null,this._overflowTabs=[],this._overflowTabGroups=[],this._overflowPinnedTabs=[],this._dropdownDisposable=new B,this._onDrop=new m,this.onDrop=this._onDrop.event,this._onGroupDragStart=new m,this.onGroupDragStart=this._onGroupDragStart.event,this._onWillShowOverlay=new m,this.onWillShowOverlay=this._onWillShowOverlay.event,this._element=document.createElement("div"),this._element.className="dv-tabs-and-actions-container",x(this._element,"dv-full-width-single-tab",this.accessor.options.singleTabMode==="fullwidth"),this.rightActionsContainer=document.createElement("div"),this.rightActionsContainer.className="dv-right-actions-container",this.leftActionsContainer=document.createElement("div"),this.leftActionsContainer.className="dv-left-actions-container",this.preActionsContainer=document.createElement("div"),this.preActionsContainer.className="dv-pre-actions-container",this.tabs=new mr(t,e,{showTabsOverflowControl:!e.options.disableTabsOverflowList}),this.voidContainer=new nr(this.accessor,this.group),this.tabs.voidContainer=this.voidContainer.element,this._element.appendChild(this.preActionsContainer),this._element.appendChild(this.tabs.element),this._element.appendChild(this.leftActionsContainer),this._element.appendChild(this.voidContainer.element),this._element.appendChild(this.rightActionsContainer),this.tabs.setExtendedDropZone(this._element),this.addDisposables(this.tabs.onDrop(i=>this._onDrop.fire(i)),this.tabs.onWillShowOverlay(i=>this._onWillShowOverlay.fire(i)),e.onDidOptionsChange(()=>{this.tabs.showTabsOverflowControl=!e.options.disableTabsOverflowList}),this.tabs.onOverflowTabsChange(i=>{this.toggleDropdown(i)}),this.tabs,this._onWillShowOverlay,this._onDrop,this._onGroupDragStart,this.voidContainer,this.voidContainer.onDragStart(i=>{this._onGroupDragStart.fire({nativeEvent:i,group:this.group})}),this.voidContainer.onDrop(i=>{this.tabs.handleVoidDrop(i.nativeEvent)||this._onDrop.fire({event:i.nativeEvent,index:this.tabs.size})}),this.voidContainer.onWillShowOverlay(i=>{this._onWillShowOverlay.fire(new Te(i,{kind:"header_space",panel:this.group.activePanel,api:this.accessor.api,group:this.group,getData:N}))}),z(this.leftActionsContainer,"dragleave",i=>{let n=i.relatedTarget;!this.leftActionsContainer.contains(n)&&!this._element.contains(n)&&this.tabs.clearExternalAnimState()}),z(this.voidContainer.element,"dragleave",i=>{let n=i.relatedTarget;this.voidContainer.element.contains(n)||(this._element.contains(n)?this.tabs.setExternalInsertionIndex(null):this.tabs.clearExternalAnimState())}),z(this.voidContainer.element,"pointerdown",i=>{if(!i.defaultPrevented&&!this.accessor.options.disableFloatingGroups&&i.shiftKey&&this.group.api.location.type!=="floating"&&this.group.api.location.type!=="edge"){i.preventDefault();let{top:n,left:o}=this.element.getBoundingClientRect(),{top:r,left:s}=this.accessor.element.getBoundingClientRect();this.accessor.addFloatingGroup(this.group,{x:o-s+20,y:n-r+20,inDragMode:!0})}}))}show(){this.hidden||(this.element.style.display="")}hide(){this._element.style.display="none"}setRightActionsElement(e){this.rightActions!==e&&(this.rightActions&&(this.rightActions.remove(),this.rightActions=void 0),e&&(this.rightActionsContainer.appendChild(e),this.rightActions=e))}setLeftActionsElement(e){this.leftActions!==e&&(this.leftActions&&(this.leftActions.remove(),this.leftActions=void 0),e&&(this.leftActionsContainer.appendChild(e),this.leftActions=e))}setPrefixActionsElement(e){this.preActions!==e&&(this.preActions&&(this.preActions.remove(),this.preActions=void 0),e&&(this.preActionsContainer.appendChild(e),this.preActions=e))}isActive(e){return this.tabs.isActive(e)}indexOf(e){return this.tabs.indexOf(e)}getTabId(e){return this.tabs.getTabId(e)}getPanelForTab(e){return this.tabs.getPanelForTab(e)}setActive(e){}reorder(e){this.tabs.reorder(e)}delete(e){this.tabs.delete(e),this.updateClassnames()}setActivePanel(e){this.tabs.setActivePanel(e)}focusActiveTab(){this.tabs.focusActiveTab()}openPanel(e,t=this.tabs.size){this.tabs.openPanel(e,t),this.updateClassnames()}closePanel(e){this.delete(e.id)}setOverflowExclude(e){this.tabs.setOverflowExclude(e)}setForcedOverflow(e){this.tabs.setForcedOverflow(e)}setPinnedSticky(e){this.tabs.setPinnedSticky(e)}refreshOverflow(){this.tabs.refreshOverflow()}setPinnedRow(e){this._pinnedRow!==e&&(this._pinnedRow&&this._pinnedRow.remove(),this._pinnedRow=e,e&&(e.classList.add("dv-pinned-row"),this._element.insertBefore(e,this._element.firstChild)),x(this._element,"dv-tabs-and-actions-container--pinned-row",!!e))}setDropIndexResolver(e){this._dropIndexResolver=e}resolveDrop(e,t){let i=this._dropIndexResolver(e,t);return typeof i=="number"?{index:i}:i}updateClassnames(){x(this._element,"dv-single-tab",this.size===1)}toggleDropdown(e){let t=e.reset?[]:e.tabs,i=e.reset?[]:e.tabGroups,n=e.reset?[]:e.pinnedTabs;this._overflowTabs=t,this._overflowTabGroups=i,this._overflowPinnedTabs=n;let o=this._overflowTabs.length+this._overflowPinnedTabs.length;if(o>0&&this.dropdownPart){this.dropdownPart.update({tabs:o});return}if(o===0){this._dropdownDisposable.dispose();return}let r=document.createElement("div");r.className="dv-tabs-overflow-dropdown-root";let s=br();s.update({tabs:o}),this.dropdownPart=s,r.appendChild(s.element),this.rightActionsContainer.prepend(r),this._dropdownDisposable.value=new P(O.from(()=>{var a,d;r.remove(),(a=this.dropdownPart)===null||a===void 0||(d=a.dispose)===null||d===void 0||d.call(a),this.dropdownPart=null}),z(r,"pointerdown",a=>{a.preventDefault()},{capture:!0}),z(r,"click",a=>{let d=St(r),l={x:a.clientX,y:a.clientY,zIndex:d?.style.zIndex?`calc(${d.style.zIndex} * 2)`:void 0},{context:h,rowRenderers:c}=this.createOverflowRenderContext(r,l),v=this.accessor.advancedOverflowService;try{v?v.renderOverflow({group:this.group,overflowTabs:[...this._overflowTabs],overflowTabGroups:[...this._overflowTabGroups],pinnedOverflowTabs:[...this._overflowPinnedTabs],context:h}):h.open(this.renderFreeOverflowList(h))}catch(p){throw c.dispose(),p}}))}createOverflowRenderContext(e,t){let i=new Set(this._overflowTabGroups),n=this.group.model.getTabGroups(),o=new Map,r=new Map;for(let l of n)if(r.set(l.id,l),i.has(l.id))for(let h of l.panelIds)o.set(h,l);let s=()=>this.accessor.getPopupServiceForGroup(this.group),a=new P,d=l=>{let h=document.createElement("div");h.className="dv-tabs-overflow-group-header";let c=document.createElement("span");c.className="dv-tabs-overflow-group-color",ot(c,l.color,this.accessor.tabGroupColorPalette),h.appendChild(c);let v=document.createElement("span");if(v.className="dv-tabs-overflow-group-label",v.textContent=l.label||l.id,h.appendChild(v),l.collapsed){let p=document.createElement("span");p.className="dv-tabs-overflow-group-collapsed-badge",p.textContent=`${l.panelIds.length}`,h.appendChild(p)}return h.addEventListener("click",()=>{s().close(),l.collapsed&&l.expand();let p=l.panelIds[0];if(p){let g=this.group.panels.find(u=>u.id===p);this.accessor.withOrigin("user",()=>g?.api.setActive())}}),h};return{context:{overflowGroupIdForPanel:l=>{var h;return(h=o.get(l))===null||h===void 0?void 0:h.id},buildGroupHeader:l=>{let h=r.get(l);if(!(!h||!i.has(h.id)))return d(h)},buildPinnedHeader:()=>{let l=document.createElement("div");l.className="dv-tabs-overflow-group-header dv-tabs-overflow-pinned-header";let h=Bt();h.classList.add("dv-tabs-overflow-pinned-icon"),l.appendChild(h);let c=document.createElement("span");return c.className="dv-tabs-overflow-group-label",c.textContent="Pinned",l.appendChild(c),l},buildRow:l=>{let h=this.group.panels.find(f=>f.id===l);if(!h)return;let c=this.tabs.tabs.find(f=>f.panel.id===l),v=o.get(l),p=h.view.createTabRenderer("headerOverflow"),g=!1,u=O.from(()=>{if(!g){var f;g=!0,(f=p.dispose)===null||f===void 0||f.call(p)}});a.isDisposed?u.dispose():a.addDisposables(u);let b=p.element,_=document.createElement("div");x(_,"dv-tab",!0),x(_,"dv-active-tab",h.api.isActive),x(_,"dv-inactive-tab",!h.api.isActive),v&&x(_,"dv-tab--grouped",!0);let w=()=>{v?.collapsed&&v.expand(),c?.element.scrollIntoView({block:"nearest",inline:"nearest"}),this.accessor.withOrigin("user",()=>h.api.setActive())};return _.addEventListener("click",f=>{s().close(),!f.defaultPrevented&&w()}),_.appendChild(b),{element:_,panel:h,activate:()=>{s().close(),w()},dispose:()=>{a.removeDisposable(u),u.dispose()}}},open:l=>{s().openPopover(l,t,{onClose:()=>a.dispose()})},close:()=>s().close(),focusTrigger:()=>{e.tabIndex=-1,e.focus()}},rowRenderers:a}}renderFreeOverflowList(e){let t=document.createElement("div");t.style.overflow="auto",t.className="dv-tabs-overflow-container";let i=this._overflowPinnedTabs.map(o=>e.buildRow(o)).filter(o=>o!=null);if(i.length>0){t.appendChild(e.buildPinnedHeader());for(let o of i)t.appendChild(o.element)}let n=new Set;for(let o of this.tabs.tabs.filter(r=>this._overflowTabs.includes(r.panel.id))){let r=e.overflowGroupIdForPanel(o.panel.id);if(r&&!n.has(r)){n.add(r);let a=e.buildGroupHeader(r);a&&t.appendChild(a)}let s=e.buildRow(o.panel.id);s&&t.appendChild(s.element)}return t}updateDragAndDropState(){this.tabs.updateDragAndDropState(),this.voidContainer.updateDragAndDropState()}updateTabGroups(){this.tabs.updateTabGroups()}refreshTabGroupAccent(){this.tabs.refreshTabGroupAccent()}},_r=class extends P{get label(){return this._label}get color(){return this._color}get componentParams(){return this._componentParams}setLabel(e){this.isDisposed||this._label===e||(this._label=e,this._onDidChange.fire())}setColor(e){if(this.isDisposed)return;let t=e===""?void 0:e;this._color!==t&&(this._color=t,this._onDidChange.fire())}setComponentParams(e){this.isDisposed||(this._componentParams=e,this._onDidChange.fire())}get collapsed(){return this._collapsed}get panelIds(){return this._panelIds}get size(){return this._panelIds.length}get isEmpty(){return this._panelIds.length===0}constructor(e,t){var i,n;super(),this.id=e,this._collapsed=!1,this._panelIds=[],this._onDidChange=new m,this.onDidChange=this._onDidChange.event,this._onDidPanelChange=new m,this.onDidPanelChange=this._onDidPanelChange.event,this._onDidCollapseChange=new m,this.onDidCollapseChange=this._onDidCollapseChange.event,this._onDidDestroy=new m,this.onDidDestroy=this._onDidDestroy.event,this._label=(i=t?.label)!==null&&i!==void 0?i:"",this._color=t?.color===""?void 0:t?.color,this._collapsed=(n=t?.collapsed)!==null&&n!==void 0?n:!1,this._componentParams=t?.componentParams,this.addDisposables(this._onDidChange,this._onDidPanelChange,this._onDidCollapseChange,this._onDidDestroy)}setOwner(e){this._owner=e}addPanel(e,t){if(!this.isDisposed){if(this._owner){this._owner.addPanel(e,t);return}this._panelIds.includes(e)||(this.insertMember(e,t),this.notifyPanelChange(e,"add"))}}removePanel(e){if(this.isDisposed)return!1;if(this._owner)return this._owner.removePanel(e);let t=this.removeMember(e);return t&&this.notifyPanelChange(e,"remove"),t}insertMember(e,t){if(this.isDisposed||this._panelIds.includes(e))return;let i=t===void 0?this._panelIds.length:Math.max(0,Math.min(t,this._panelIds.length));this._panelIds.splice(i,0,e)}notifyPanelChange(e,t){this.isDisposed||this._onDidPanelChange.fire({panelId:e,type:t})}removeMember(e){if(this.isDisposed)return!1;let t=this._panelIds.indexOf(e);return t===-1?!1:(this._panelIds.splice(t,1),!0)}indexOfPanel(e){return this._panelIds.indexOf(e)}containsPanel(e){return this._panelIds.includes(e)}collapse(){this.isDisposed||this._collapsed||(this._collapsed=!0,this._onDidCollapseChange.fire(!0))}expand(){this.isDisposed||!this._collapsed||(this._collapsed=!1,this._onDidCollapseChange.fire(!1))}toggle(){this._collapsed?this.expand():this.collapse()}toJSON(){let e={id:this.id,collapsed:this._collapsed,panelIds:[...this._panelIds]};return this._label&&(e.label=this._label),this._color!==void 0&&(e.color=this._color),this._componentParams!==void 0&&(e.componentParams=this._componentParams),e}dispose(){this._onDidDestroy.fire(),super.dispose()}};function Ae(e){let{at:t,index:i}=e;if(t!==void 0&&i!==void 0)throw new Error("dockview: index cannot be combined with at");return t===void 0?i===void 0?void 0:{index:i}:t}function Ee(e){var t;return(t=e?.tabGroup)!==null&&t!==void 0?t:void 0}function jt(e){return Ee(e)===void 0?e?.index:void 0}var $e=class extends _t{get nativeEvent(){return this.options.nativeEvent}get position(){return this.options.position}get panel(){return this.options.panel}get index(){return this.options.index}get at(){return this.options.at}get group(){return this.options.group}get api(){return this.options.api}constructor(e){super(),this.options=e}getData(){return this.options.getData()}},at=class extends $e{get kind(){return this._kind}get edgeGroup(){return this._edgeGroup}constructor(e){super(e),this._kind=e.kind,this._edgeGroup=!!e.edgeGroup}},rn=class extends P{get tabGroups(){return this._tabGroups}get element(){throw new Error("dockview: not supported")}get activePanel(){return this._activePanel}get contentContainerId(){return this.contentContainer.element.id}get contentDropTarget(){return this.contentContainer.dropTarget}get locked(){return this._locked}set locked(e){this._locked=e,x(this.container,"dv-locked-groupview",e==="no-drop-target"||e)}get isActive(){return this._isGroupActive}get panels(){return this._panels}get size(){return this._panels.length}get isEmpty(){return this._panels.length===0}get hasWatermark(){return!!(this.watermark&&this.container.contains(this.watermark.element))}get header(){return this.tabsContainer}get tabsListElement(){return this.tabsContainer.tabsListElement}getPanelForTab(e){return this.tabsContainer.getPanelForTab(e)}get isContentFocused(){let e=this.contentContainer.element,t=Ue(e);return t?wt(t,e):!1}get headerPosition(){var e;return(e=this._headerPosition)!==null&&e!==void 0?e:"top"}set headerPosition(e){this._headerPosition=e,this.invalidateHeaderSize(),re(this.container,"dv-groupview-header-top","dv-groupview-header-bottom","dv-groupview-header-left","dv-groupview-header-right"),se(this.container,`dv-groupview-header-${e}`);let t=e==="top"||e==="bottom"?"horizontal":"vertical",i=this._headerDirection;if(this._headerDirection=t,this.tabsContainer.direction=t,this.header.direction=t,this.panels.length>0&&this.layoutContent(),this.updateHeaderActions(),i!==void 0&&i!==t){var n;(n=this.groupPanel)===null||n===void 0||n.api._onDidHeaderDirectionChange.fire({direction:t,position:e})}}get location(){return this._location}set location(e){this._location=e,x(this.container,"dv-groupview-floating",!1),x(this.container,"dv-groupview-popout",!1),x(this.container,"dv-groupview-edge",!1);let t=i=>{this.contentContainer.dropTarget.setTargetZones(i),this.contentContainer.pointerDropTarget.setTargetZones(i)};switch(e.type){case"grid":t(["top","bottom","left","right","center"]);break;case"floating":t(["top","bottom","left","right","center"]),x(this.container,"dv-groupview-floating",!0);break;case"popout":t(["top","bottom","left","right","center"]),x(this.container,"dv-groupview-popout",!0);break;case"edge":t(["center"]),x(this.container,"dv-groupview-edge",!0);break}this.groupPanel.api._onDidLocationChange.fire({location:this.location})}constructor(e,t,i,n,o){var r,s;super(),this.container=e,this.accessor=t,this.id=i,this.options=n,this.groupPanel=o,this._isGroupActive=!1,this._locked=!1,this._location={type:"grid"},this.mostRecentlyUsed=[],this._overwriteRenderContainer=null,this._overwriteDropTargetContainer=null,this._onDidChange=new m,this.onDidChange=this._onDidChange.event,this._width=0,this._height=0,this._panels=[],this._panelDisposables=new Map,this._tabGroupDisposables=new Map,this._pendingMicrotaskDisposables=new Set,this._onMove=new m,this.onMove=this._onMove.event,this._onDidDrop=new m,this.onDidDrop=this._onDidDrop.event,this._onWillDrop=new m,this.onWillDrop=this._onWillDrop.event,this._onWillShowOverlay=new m,this.onWillShowOverlay=this._onWillShowOverlay.event,this._onTabDragStart=new m,this.onTabDragStart=this._onTabDragStart.event,this._onGroupDragStart=new m,this.onGroupDragStart=this._onGroupDragStart.event,this._onDidAddPanel=new m,this.onDidAddPanel=this._onDidAddPanel.event,this._onDidPanelTitleChange=new m,this.onDidPanelTitleChange=this._onDidPanelTitleChange.event,this._onDidPanelParametersChange=new m,this.onDidPanelParametersChange=this._onDidPanelParametersChange.event,this._onDidRemovePanel=new m,this.onDidRemovePanel=this._onDidRemovePanel.event,this._onDidChangeTabOrder=new m,this.onDidChangeTabOrder=this._onDidChangeTabOrder.event,this._onDidActivePanelChange=new m,this.onDidActivePanelChange=this._onDidActivePanelChange.event,this._onUnhandledDragOver=new m,this.onUnhandledDragOver=this._onUnhandledDragOver.event,this._pinChangesBatched=!1,this._tabGroups=[],this._tabGroupMap=new Map,this._strip=new pr(a=>this._isPinned(a)),this._tabGroupIdCounter=0,this._pendingTabGroupUpdate=!1,this._onDidCreateTabGroup=new m,this.onDidCreateTabGroup=this._onDidCreateTabGroup.event,this._onDidDestroyTabGroup=new m,this.onDidDestroyTabGroup=this._onDidDestroyTabGroup.event,this._onDidAddPanelToTabGroup=new m,this.onDidAddPanelToTabGroup=this._onDidAddPanelToTabGroup.event,this._onDidRemovePanelFromTabGroup=new m,this.onDidRemovePanelFromTabGroup=this._onDidRemovePanelFromTabGroup.event,this._onDidTabGroupChange=new m,this.onDidTabGroupChange=this._onDidTabGroupChange.event,this._onDidTabGroupCollapsedChange=new m,this.onDidTabGroupCollapsedChange=this._onDidTabGroupCollapsedChange.event,x(this.container,"dv-groupview",!0),this.container.setAttribute("role","region"),this._api=new Ke(this.accessor),this.tabsContainer=new fr(this.accessor,this.groupPanel),this.contentContainer=new Ui(this.accessor,this),e.append(this.tabsContainer.element,this.contentContainer.element),this.header.hidden=!!n.hideHeader,this.locked=(r=n.locked)!==null&&r!==void 0?r:!1,this.headerPosition=(s=n.headerPosition)!==null&&s!==void 0?s:t.defaultHeaderPosition,this.addDisposables(_e(this.tabsContainer.element,()=>{if(this.isDisposed)return;let a=this.measureHeaderSize();a!==this._cachedHeaderSize&&(this._cachedHeaderSize=a,this.layout(this._width,this._height))}),this._onDidPanelTitleChange.event(()=>this.updateAccessibleLabel()),this._onTabDragStart,this._onGroupDragStart,this._onWillShowOverlay,this.tabsContainer.onTabDragStart(a=>{this._onTabDragStart.fire(a)}),this.tabsContainer.onGroupDragStart(a=>{this._onGroupDragStart.fire(a)}),this.tabsContainer.onDrop(a=>{let d=N(),l=d?.viewId===this.accessor.id?d.panelId:null,h=l?this.tabsContainer.resolveDrop(l,a.index):{index:a.index};this.handleDropEvent("header",a.event,"center",h.index,void 0,void 0,{target:this._pinnedSafeTarget(l,h,this._tabDropTarget(a,h.index)),pinned:h.pinned})}),this.contentContainer.onDidFocus(()=>{this.accessor.doSetGroupActive(this.groupPanel)}),this.contentContainer.onDidBlur(()=>{}),this.contentContainer.dropTarget.onDrop(a=>{this.handleDropEvent("content",a.nativeEvent,a.position,void 0,a.edge,a.edgeGroup)}),this.contentContainer.pointerDropTarget.onDrop(a=>{this.handleDropEvent("content",a.nativeEvent,a.position,void 0,a.edge,a.edgeGroup)}),this.tabsContainer.onWillShowOverlay(a=>{this._onWillShowOverlay.fire(a)}),this.contentContainer.dropTarget.onWillShowOverlay(a=>{this._onWillShowOverlay.fire(new Te(a,{kind:"content",panel:this.activePanel,api:this._api,group:this.groupPanel,getData:N}))}),this.contentContainer.pointerDropTarget.onWillShowOverlay(a=>{this._onWillShowOverlay.fire(new Te(a,{kind:"content",panel:this.activePanel,api:this._api,group:this.groupPanel,getData:N}))}),this._onMove,this._onDidChange,this._onDidDrop,this._onWillDrop,this._onDidAddPanel,this._onDidRemovePanel,this._onDidChangeTabOrder,this._onDidActivePanelChange,this._onUnhandledDragOver,this._onDidPanelTitleChange,this._onDidPanelParametersChange,this._onDidCreateTabGroup,this._onDidDestroyTabGroup,this._onDidAddPanelToTabGroup,this._onDidRemovePanelFromTabGroup,this._onDidTabGroupChange,this._onDidTabGroupCollapsedChange,this._onDidCreateTabGroup.event(()=>{this._scheduleTabGroupUpdate()}),this._onDidDestroyTabGroup.event(()=>{this._scheduleTabGroupUpdate()}),this._onDidAddPanelToTabGroup.event(()=>{this._scheduleTabGroupUpdate()}),this._onDidRemovePanelFromTabGroup.event(()=>{this._scheduleTabGroupUpdate()}),this._onDidTabGroupChange.event(()=>{this._scheduleTabGroupUpdate()}),this._onDidTabGroupCollapsedChange.event(()=>{this._scheduleTabGroupUpdate()}))}_scheduleTabGroupUpdate(){this._pendingTabGroupUpdate||(this._pendingTabGroupUpdate=!0,queueMicrotask(()=>{this._pendingTabGroupUpdate=!1,this.isDisposed||this.tabsContainer.updateTabGroups()}))}_bracketTabGroupMutation(e){return this.accessor.mutation?this.accessor.mutation("tab-group",e):e()}createTabGroup(e){return this._bracketTabGroupMutation(()=>this._doCreateTabGroup(e))}_doCreateTabGroup(e){var t;let i=(t=e?.id)!==null&&t!==void 0?t:`tg-${this.id}-${this._tabGroupIdCounter++}`,n=new _r(i,{label:e?.label,color:e?.color,collapsed:e?.collapsed,componentParams:e?.componentParams});return this._tabGroups.push(n),this._tabGroupMap.set(i,n),n.setOwner({addPanel:(o,r)=>this.addPanelToTabGroup(i,o,r),removePanel:o=>this._strip.tabGroupOf(o)!==n?!1:(this.removePanelFromTabGroup(o),!0)}),this._tabGroupDisposables.set(i,new P(n.onDidChange(()=>{this._onDidTabGroupChange.fire({tabGroup:n})}),n.onDidCollapseChange(o=>{o?this._handleGroupCollapse(n):this._handleGroupExpand(n),this._onDidTabGroupCollapsedChange.fire({tabGroup:n})}),n.onDidDestroy(()=>{this._removeTabGroupInternal(n)}))),this._onDidCreateTabGroup.fire({tabGroup:n}),n}dissolveTabGroup(e){let t=this._tabGroupMap.get(e);t&&this._bracketTabGroupMutation(()=>{this._releaseMembers(t),t.dispose()})}_releaseMembers(e){let t=[...e.panelIds];this._strip.unwrap(e);for(let i of t)e.removeMember(i),e.notifyPanelChange(i,"remove"),this._onDidRemovePanelFromTabGroup.fire({tabGroup:e,panelId:i})}addPanelToTabGroup(e,t,i){let n=this._tabGroupMap.get(e);if(!n||!this._strip.has(t))return;let o=this._strip.tabGroupOf(t);o?.id!==e&&(this._bracketTabGroupMutation(()=>{this._unpinToJoin(this._panels.find(r=>r.id===t)),this._moveInStrip(t,()=>this._strip.move(t,{tabGroup:n,index:i}))}),this._keepActivePanelVisible())}movePanelWithinGroup(e,t,i){let n=this._tabGroupMap.get(e);n?.containsPanel(t)&&(this._moveInStrip(t,()=>this._strip.move(t,{tabGroup:n,index:i})),this.tabsContainer.updateTabGroups())}movePanelBetweenGroups(e,t,i){let n=this._tabGroupMap.get(t);!n||!this._strip.has(e)||this._moveInStrip(e,()=>this._strip.move(e,{tabGroup:n,index:i}))}moveTabGroup(e,t){let i=this._tabGroupMap.get(e);if(!i||i.panelIds.length===0)return;let n=new Set(i.panelIds),o=0;for(let r=0;r<Math.min(t,this._panels.length);r++)n.has(this._panels[r].id)&&o++;this._strip.moveTabGroup(i,Math.max(0,t-o)),this._applyStrip(),this.tabsContainer.updateTabGroups()}_isPinned(e){return e.api.isPinned}_unpinToJoin(e){e?.isPinned&&(this._isPinned(e)?e.api.setPinned(!1):e.setPinned(!1))}batchPinChanges(e){this._pinChangesBatched=!0;try{e()}finally{this._pinChangesBatched=!1}this.reconcilePinnedOrder(),this.tabsContainer.refreshOverflow()}reconcilePinnedOrder(){let e=this._strip.reconcilePinned();if(e.length===0)return;let t=()=>{this._applyStrip();for(let{panel:i,leftTabGroup:n}of e)n&&(n.notifyPanelChange(i.id,"remove"),this._onDidRemovePanelFromTabGroup.fire({tabGroup:n,panelId:i.id}),n.isEmpty&&n.dispose())};e.some(({leftTabGroup:i})=>i)?this._bracketTabGroupMutation(t):t()}_moveInStrip(e,t){let i=this._strip.tabGroupOf(e);t();let n=this._strip.tabGroupOf(e);if(this._applyStrip(),i&&i===n){i.notifyPanelChange(e,"remove"),i.notifyPanelChange(e,"add");return}i&&(i.notifyPanelChange(e,"remove"),this._onDidRemovePanelFromTabGroup.fire({tabGroup:i,panelId:e}),i.isEmpty&&i.dispose()),n&&(n.notifyPanelChange(e,"add"),this._onDidAddPanelToTabGroup.fire({tabGroup:n,panelId:e}))}_applyStrip(){let e=this._panels.map(s=>s.id),t=this._strip.toArray();this._panels.splice(0,this._panels.length,...t);let i=new Set(t.map(s=>s.id)),n=new Set(e),o=t.map(s=>s.id).filter(s=>n.has(s)),r=e.filter(s=>i.has(s));o.some((s,a)=>r[a]!==s)&&(this.tabsContainer.reorder(o),this._onDidChangeTabOrder.fire())}_syncActiveTab(){this._activePanel&&(this.tabsContainer.setActivePanel(this._activePanel),this.contentContainer.setLabelledBy(this.tabsContainer.getTabId(this._activePanel.id)))}removePanelFromTabGroup(e){this._strip.tabGroupOf(e)&&this._bracketTabGroupMutation(()=>this._moveInStrip(e,()=>this._strip.leave(e)))}getTabGroups(){return this._tabGroups}getTabGroupsInTabOrder(){let e=this._strip.tabGroups();return[...e,...this._tabGroups.filter(t=>!e.includes(t))]}updateTabGroups(){this.tabsContainer.updateTabGroups()}refreshTabGroupAccent(){this.tabsContainer.refreshTabGroupAccent()}refreshWatermark(){if(this.watermark){var e,t;this.watermark.element.remove(),(e=(t=this.watermark).dispose)===null||e===void 0||e.call(t),this.watermark=void 0}this.updateContainer()}getTabGroupForPanel(e){return this._findTabGroupForPanel(e)}tabStripTargetOf(e){let t=this._strip.tabGroupOf(e);return t?{tabGroup:t,index:t.indexOfPanel(e)}:{index:this._panels.findIndex(i=>i.id===e)}}_findTabGroupForPanel(e){return this._strip.tabGroupOf(e)}_removeTabGroupInternal(e){let t=this._tabGroups.indexOf(e);if(t!==-1){this._tabGroups.splice(t,1),this._tabGroupMap.delete(e.id),e.setOwner(void 0),e.isEmpty||this.isDisposed?this._strip.unwrap(e):this._bracketTabGroupMutation(()=>this._releaseMembers(e)),this._applyStrip(),this._onDidDestroyTabGroup.fire({tabGroup:e});let i=this._tabGroupDisposables.get(e.id);this._tabGroupDisposables.delete(e.id),i&&(this._pendingMicrotaskDisposables.add(i),queueMicrotask(()=>{this._pendingMicrotaskDisposables.delete(i),i.dispose()}))}}_keepActivePanelVisible(){let e=this._activePanel&&this._findTabGroupForPanel(this._activePanel.id);e?.collapsed&&this._handleGroupCollapse(e)}_handleGroupCollapse(e){if(!this._activePanel||!e.containsPanel(this._activePanel.id))return;let t=this._panels.indexOf(this._activePanel);for(let i=t+1;i<this._panels.length;i++){let n=this._panels[i],o=this._findTabGroupForPanel(n.id);if(!o?.collapsed){this.doSetActivePanel(n),this.updateContainer();return}}for(let i=t-1;i>=0;i--){let n=this._panels[i],o=this._findTabGroupForPanel(n.id);if(!o?.collapsed){this.doSetActivePanel(n),this.updateContainer();return}}this.contentContainer.closePanel(),this.doSetActivePanel(void 0),this.updateContainer()}_handleGroupExpand(e){if(this._activePanel)return;let t=e.panelIds[0];if(t){let i=this._panels.find(n=>n.id===t);i&&(this.doSetActivePanel(i),this.updateContainer())}}restoreTabGroups(e){for(let t of e){let i=/-(\d+)$/.exec(t.id);if(i){let n=Number.parseInt(i[1],10)+1;n>this._tabGroupIdCounter&&(this._tabGroupIdCounter=n)}}for(let t of e){let i=this.createTabGroup({id:t.id,label:t.label,color:t.color,componentParams:t.componentParams}),n=this._tabGroupMap.get(i.id);for(let o of t.panelIds)this._strip.has(o)&&!this._strip.tabGroupOf(o)&&(this._strip.move(o,{tabGroup:n}),this._strip.tabGroupOf(o)===n&&n.notifyPanelChange(o,"add"));this._applyStrip(),t.collapsed&&i.collapse(),i.isEmpty&&i.dispose()}}focusContent(){this.contentContainer.element.focus()}focusActiveTab(){this.tabsContainer.focusActiveTab()}set renderContainer(e){this.panels.forEach(t=>{this.renderContainer.detatch(t)}),this._overwriteRenderContainer=e,this.panels.forEach(t=>{this.rerender(t)}),this.panels.length>0&&this.layoutContent()}get renderContainer(){var e;return(e=this._overwriteRenderContainer)!==null&&e!==void 0?e:this.accessor.overlayRenderContainer}set dropTargetContainer(e){this._overwriteDropTargetContainer=e}get dropTargetContainer(){var e;return this._location.type==="floating"&&this.accessor.rootDropTargetContainer.disabled?this.accessor.floatingDropTargetContainer:(e=this._overwriteDropTargetContainer)!==null&&e!==void 0?e:this.accessor.rootDropTargetContainer}initialize(){this.options.panels&&this.options.panels.forEach(e=>{this.doAddPanel(e)}),this.options.activePanel&&this.openPanel(this.options.activePanel),this.setActive(this.isActive,!0),this.updateContainer(),this.updateHeaderActions()}updateHeaderActions(){var e;(e=this.accessor.headerActionsService)===null||e===void 0||e.refresh(this.groupPanel)}attachHeaderAction(e,t){switch(e){case"left":this.tabsContainer.setLeftActionsElement(t);break;case"right":this.tabsContainer.setRightActionsElement(t);break;case"prefix":this.tabsContainer.setPrefixActionsElement(t);break}}rerender(e){this.contentContainer.renderPanel(e,{asActive:!1})}indexOf(e){return this._panels.indexOf(e)}toJSON(){var e;let t={views:this._panels.map(i=>i.id),activeView:(e=this._activePanel)===null||e===void 0?void 0:e.id,id:this.id};return this.locked!==!1&&(t.locked=this.locked),this.header.hidden&&(t.hideHeader=!0),this.headerPosition!=="top"&&(t.headerPosition=this.headerPosition),this._tabGroups.length>0&&(t.tabGroups=this._tabGroups.map(i=>i.toJSON())),t}moveToNext(e){var t,i,n;(t=e)!==null&&t!==void 0||(e={}),(n=(i=e).panel)!==null&&n!==void 0||(i.panel=this.activePanel);let o=e.panel?this.panels.indexOf(e.panel):-1,r;if(o<this.panels.length-1)r=o+1;else{if(e.suppressRoll)return;r=0}this.openPanel(this.panels[r])}moveToPrevious(e){var t,i,n;if((t=e)!==null&&t!==void 0||(e={}),(n=(i=e).panel)!==null&&n!==void 0||(i.panel=this.activePanel),!e.panel)return;let o=this.panels.indexOf(e.panel),r;if(o>0)r=o-1;else{if(e.suppressRoll)return;r=this.panels.length-1}this.openPanel(this.panels[r])}containsPanel(e){return this.panels.includes(e)}init(e){}update(e){}focus(){var e;(e=this._activePanel)===null||e===void 0||e.focus()}openPanel(e,t={}){let i=Ae(t),n=jt(i),o=typeof n!="number"||n>this.panels.length?this.panels.length:Math.max(0,n),r=this._strip.has(e.id)?void 0:this._tabGroupNamedBy(i);r?.isDisposed===!1&&this._unpinToJoin(e);let s=!!t.skipSetActive||!!r?.collapsed;return e.updateParentGroup(this.groupPanel,{skipSetActive:s}),this.doAddPanel(e,o,{skipSetActive:s,target:r?{tabGroup:r,index:i?.index}:void 0}),r&&this._strip.tabGroupOf(e.id)===r&&this._bracketTabGroupMutation(()=>{r.notifyPanelChange(e.id,"add"),this._onDidAddPanelToTabGroup.fire({tabGroup:r,panelId:e.id})}),this.invalidateHeaderSize(),this._activePanel===e?(this.contentContainer.openPanel(e),this._panels.indexOf(e)):(s||this.doSetActivePanel(e),t.skipSetGroupActive||this.accessor.doSetGroupActive(this.groupPanel),s?e.runEvents():this.updateContainer(),this._panels.indexOf(e))}movePanel(e,t={}){if(!this._strip.has(e.id))return;let{at:i}=t,n=this._tabGroupNamedBy(i);this._bracketTabGroupMutation(()=>{n&&this._unpinToJoin(e),this._moveInStrip(e.id,()=>{var o;return this._strip.move(e.id,n?{tabGroup:n,index:i?.index}:{index:(o=jt(i))!==null&&o!==void 0?o:this._panels.length})})}),!t.skipSetActive&&!n?.collapsed&&(this.doSetActivePanel(e),this.updateContainer()),n&&this._keepActivePanelVisible()}removePanel(e,t){let i=typeof e=="string"?e:e.id,n=this._panels.find(o=>o.id===i);if(!n)throw new Error("invalid operation");return this._removePanel(n,t)}closeAllPanels(){if(this.panels.length>0){let e=[...this.panels];for(let t of e)this.doClose(t)}else this.accessor.removeGroup(this.groupPanel)}closePanel(e){this.doClose(e)}doClose(e){let t=this.panels.length===1&&this.accessor.isLastGridGroup(this.groupPanel);this.accessor.removePanel(e,t&&this.accessor.options.noPanelsOverlay==="emptyGroup"?{removeEmptyGroup:!1}:void 0)}isPanelActive(e){return this._activePanel===e}updateActions(e){this.tabsContainer.setRightActionsElement(e)}setActive(e,t=!1){if(!this.isDisposed&&!(!t&&this.isActive===e)){if(this._isGroupActive=e,x(this.container,"dv-active-group",e),x(this.container,"dv-inactive-group",!e),this.tabsContainer.setActive(this.isActive),!this._activePanel&&this.panels.length>0){let i=this._panels.find(n=>{let o=this._findTabGroupForPanel(n.id);return!o?.collapsed});i&&this.doSetActivePanel(i)}this.updateContainer()}}layout(e,t){this._width=e,this._height=t,this.layoutContent()}layoutContent(){var e;let{width:t,height:i}=this.contentDimensions();this.contentContainer.layout(t,i),!((e=this._activePanel)===null||e===void 0)&&e.layout&&this._activePanel.layout(t,i)}relayout(){this.invalidateHeaderSize(),this.layout(this._width,this._height)}measureHeaderSize(){let e=this.tabsContainer.element;return this.headerPosition==="top"||this.headerPosition==="bottom"?e.offsetHeight:e.offsetWidth}invalidateHeaderSize(){this._cachedHeaderSize=void 0}contentDimensions(){var e;let t=this.headerPosition==="top"||this.headerPosition==="bottom",i=(e=this._cachedHeaderSize)!==null&&e!==void 0?e:this._cachedHeaderSize=this.measureHeaderSize();return{width:t?this._width:Math.max(0,this._width-i),height:t?Math.max(0,this._height-i):this._height}}_removePanel(e,t){let i=this._activePanel===e;if(this.doRemovePanel(e),this.invalidateHeaderSize(),i&&this.panels.length>0){let n=this.mostRecentlyUsed[0];this.openPanel(n,{skipSetActive:t?.skipSetActive,skipSetGroupActive:t?.skipSetActiveGroup})}return t?.skipSetActive||this.updateContainer(),e}doRemovePanel(e){if(this._activePanel===e&&this.contentContainer.closePanel(),this.tabsContainer.delete(e.id),this.mostRecentlyUsed.includes(e)){let n=this.mostRecentlyUsed.indexOf(e);this.mostRecentlyUsed.splice(n,1)}let t=this._panelDisposables.get(e.id);t&&(t.dispose(),this._panelDisposables.delete(e.id));let i=this._strip.tabGroupOf(e.id);i?this._bracketTabGroupMutation(()=>{this._strip.remove(e.id),this._applyStrip(),i.notifyPanelChange(e.id,"remove"),this._onDidRemovePanelFromTabGroup.fire({tabGroup:i,panelId:e.id}),i.isEmpty&&i.dispose()}):(this._strip.remove(e.id),this._applyStrip()),this._activePanel===e&&this._panels.length===0&&this.doSetActivePanel(void 0),this._onDidRemovePanel.fire({panel:e})}doAddPanel(e,t=this.panels.length,i){let n=this._strip.has(e.id);if(!n){var o;this._strip.add(e,(o=i?.target)!==null&&o!==void 0?o:{index:t},t),t=this._strip.toArray().indexOf(e)}this.tabsContainer.show(),this.contentContainer.show(),this.tabsContainer.openPanel(e,t),i?.skipSetActive?e.api.renderer==="always"&&this.contentContainer.renderPanel(e,{asActive:!1}):this.contentContainer.openPanel(e),!n&&(this.updateMru(e),this._panels.splice(0,this._panels.length,...this._strip.toArray()),this._panelDisposables.set(e.id,new P(e.api.onDidTitleChange(r=>this._onDidPanelTitleChange.fire(r)),e.api.onDidParametersChange(r=>this._onDidPanelParametersChange.fire(r)),e.api.onDidChangePinned(()=>{this._pinChangesBatched||(this.reconcilePinnedOrder(),this.tabsContainer.refreshOverflow())}))),this._onDidAddPanel.fire({panel:e}))}doSetActivePanel(e){if(this._activePanel!==e){if(this._activePanel=e,e){var t,i,n;this._syncActiveTab(),this.contentContainer.openPanel(e),this.layoutContent(),this.updateMru(e),this.contentContainer.refreshFocusState(),this._onDidActivePanelChange.fire({panel:e,origin:(t=(i=(n=this.accessor).currentOrigin)===null||i===void 0?void 0:i.call(n))!==null&&t!==void 0?t:"user"})}else this.tabsContainer.setActivePanel(void 0);this.updateAccessibleLabel()}}updateAccessibleLabel(){var e;let t=(e=this._activePanel)===null||e===void 0?void 0:e.title;t?this.container.setAttribute("aria-label",t):this.container.removeAttribute("aria-label")}updateMru(e){this.mostRecentlyUsed.includes(e)&&this.mostRecentlyUsed.splice(this.mostRecentlyUsed.indexOf(e),1),this.mostRecentlyUsed=[e,...this.mostRecentlyUsed]}updateContainer(){this.panels.forEach(n=>n.runEvents());let e=this.isEmpty||!this._activePanel;if(e&&!this.watermark){let n=this.accessor.createWatermarkComponent();n.init({containerApi:this._api,group:this.groupPanel}),this.watermark=n,z(this.watermark.element,"pointerdown",()=>{this.isActive||this.accessor.doSetGroupActive(this.groupPanel)}),this.contentContainer.element.appendChild(this.watermark.element)}if(!e&&this.watermark){var t,i;this.watermark.element.remove(),(t=(i=this.watermark).dispose)===null||t===void 0||t.call(i),this.watermark=void 0}}canDisplayOverlay(e,t,i){let n=new Xt(e,i,t,N,this.accessor.getPanel(this.id));return this._onUnhandledDragOver.fire(n),n.isAccepted}acceptsUserDrop(e){return this.locked==="no-drop-target"?!1:!(this.locked&&e==="center")}canDisplayContentOverlay(e,t){if(!this.acceptsUserDrop(t))return!1;let i=N();return!i&&e.shiftKey&&this.location.type!=="floating"?!1:i?.viewId===this.accessor.id?!0:this.canDisplayOverlay(e,t,"content")}_tabGroupNamedBy(e){let t=Ee(e);if(t!==void 0)return this._tabGroupMap.get(typeof t=="string"?t:t.id)}_pinnedSafeTarget(e,t,i){let n=e?this.accessor.getGroupPanel(e):void 0;return n?.api.isPinned&&t.pinned!==!1&&Ee(i)!==void 0?{index:t.index}:i}_changesTabGroup(e,t){return Ee(t)!==this._strip.tabGroupOf(e)}_tabDropTarget(e,t){let{targetTabGroupId:i,indexInTabGroup:n}=e;if(i===void 0)return;let o=i===null?void 0:this._tabGroupMap.get(i);return o?{tabGroup:o,index:n??o.size}:{index:t}}confirmTabGroupDrop(e,t,i){if(this.locked==="no-drop-target"||this.locked&&i?.groupId!==this.id)return!1;let n={nativeEvent:e,position:"center",panel:this.panels[t],index:t,at:{index:t},getData:()=>i,group:this.groupPanel,api:this._api},o=new at(C(C({},n),{},{kind:"tab"}));return this._onWillDrop.fire(o),o.defaultPrevented?!1:i&&i.viewId!==this.accessor.id?(this._onDidDrop.fire(new $e(n)),!1):!0}handleDropEvent(e,t,i,n,o,r,s){var a;let d=s?.target;if(this.locked==="no-drop-target"||this.locked&&e==="header"&&((a=N())===null||a===void 0?void 0:a.groupId)!==this.id)return!1;if(e==="content"&&o)return this.accessor.dockToLayoutEdge(t,i,r),!1;function l(){switch(e){case"header":return typeof n=="number"?"tab":"header_space";case"content":return"content"}}let h=typeof n=="number"?this.panels[n]:void 0,c=e==="header"&&typeof n=="number"?d??{index:n}:void 0,v=new at({nativeEvent:t,position:i,panel:h,index:n,at:c,getData:()=>N(),kind:l(),group:this.groupPanel,api:this._api});if(this._onWillDrop.fire(v),v.defaultPrevented)return!1;let p=N();if(p?.viewId===this.accessor.id){if(e==="content"&&p.groupId===this.id&&(i==="center"||p.panelId===null&&!p.tabGroupId)||e==="header"&&p.groupId===this.id&&p.panelId===null&&!p.tabGroupId)return!1;if(p.panelId===null){let{groupId:b}=p;return this._onMove.fire({target:i,groupId:b,at:n===void 0?void 0:{index:n},tabGroupId:p.tabGroupId}),!1}if(this._strip.has(p.panelId)&&this._panels.length===1&&this.accessor.options.closeEmptyGroups!==!1&&!(e==="header"&&d!==void 0&&this._changesTabGroup(p.panelId,d)))return!1;let{groupId:g,panelId:u}=p;if(this.id===g&&!i&&this._panels.findIndex(b=>b.id===u)===n)return!1;if(s?.pinned!==void 0){let b=this._panels.find(_=>_.id===p.panelId);b?.api.setPinned(s.pinned)}return this._onMove.fire({target:i,groupId:p.groupId,itemId:p.panelId,at:c}),!0}else this._onDidDrop.fire(new $e({nativeEvent:t,position:i,panel:h,index:n,at:c,getData:()=>N(),group:this.groupPanel,api:this._api}));return!1}updateDragAndDropState(){this.tabsContainer.updateDragAndDropState()}dispose(){var e,t,i;super.dispose(),(e=this.watermark)===null||e===void 0||e.element.remove(),(t=this.watermark)===null||t===void 0||(i=t.dispose)===null||i===void 0||i.call(t),this.watermark=void 0;for(let n of[...this._tabGroups])n.dispose();for(let n of this._tabGroupDisposables.values())n.dispose();this._tabGroupDisposables.clear();for(let n of this._pendingMicrotaskDisposables)n.dispose();this._pendingMicrotaskDisposables.clear();for(let n of this.panels)n.dispose();this.tabsContainer.dispose(),this.contentContainer.dispose()}},Qt=class extends Wi{constructor(e,t,i){super(e,t),this._onDidConstraintsChangeInternal=new m,this.onDidConstraintsChangeInternal=this._onDidConstraintsChangeInternal.event,this._onDidConstraintsChange=new m,this.onDidConstraintsChange=this._onDidConstraintsChange.event,this._onDidSizeChange=new m,this.onDidSizeChange=this._onDidSizeChange.event,this.addDisposables(this._onDidConstraintsChangeInternal,this._onDidConstraintsChange,this._onDidSizeChange),i&&this.initialize(i)}setConstraints(e){this._onDidConstraintsChangeInternal.fire(e)}setSize(e){this._onDidSizeChange.fire(e)}},sn=class extends Ft{get priority(){return this._priority}get snap(){return this._snap}get minimumWidth(){return this.__minimumWidth()}get minimumHeight(){return this.__minimumHeight()}get maximumHeight(){return this.__maximumHeight()}get maximumWidth(){return this.__maximumWidth()}__minimumWidth(){let e=typeof this._minimumWidth=="function"?this._minimumWidth():this._minimumWidth;return e!==this._evaluatedMinimumWidth&&(this._evaluatedMinimumWidth=e,this.updateConstraints()),e}__maximumWidth(){let e=typeof this._maximumWidth=="function"?this._maximumWidth():this._maximumWidth;return e!==this._evaluatedMaximumWidth&&(this._evaluatedMaximumWidth=e,this.updateConstraints()),e}__minimumHeight(){let e=typeof this._minimumHeight=="function"?this._minimumHeight():this._minimumHeight;return e!==this._evaluatedMinimumHeight&&(this._evaluatedMinimumHeight=e,this.updateConstraints()),e}__maximumHeight(){let e=typeof this._maximumHeight=="function"?this._maximumHeight():this._maximumHeight;return e!==this._evaluatedMaximumHeight&&(this._evaluatedMaximumHeight=e,this.updateConstraints()),e}get isActive(){return this.api.isActive}get isVisible(){return this.api.isVisible}constructor(e,t,i,n){super(e,t,n??new Qt(e,t)),this._evaluatedMinimumWidth=0,this._evaluatedMaximumWidth=Number.MAX_SAFE_INTEGER,this._evaluatedMinimumHeight=0,this._evaluatedMaximumHeight=Number.MAX_SAFE_INTEGER,this._minimumWidth=0,this._minimumHeight=0,this._maximumWidth=Number.MAX_SAFE_INTEGER,this._maximumHeight=Number.MAX_SAFE_INTEGER,this._snap=!1,this._onDidChange=new m,this.onDidChange=this._onDidChange.event,typeof i?.minimumWidth=="number"&&(this._minimumWidth=i.minimumWidth),typeof i?.maximumWidth=="number"&&(this._maximumWidth=i.maximumWidth),typeof i?.minimumHeight=="number"&&(this._minimumHeight=i.minimumHeight),typeof i?.maximumHeight=="number"&&(this._maximumHeight=i.maximumHeight),this.api.initialize(this),this.addDisposables(this.api.onWillVisibilityChange(o=>{let{isVisible:r}=o,{accessor:s}=this._params;s.setVisible(this,r)}),this.api.onActiveChange(()=>{let{accessor:o}=this._params;o.doSetGroupActive(this)}),this.api.onDidConstraintsChangeInternal(o=>this.applyConstraints(o)),this.api.onDidSizeChange(o=>{this._onDidChange.fire({height:o.height,width:o.width})}),this._onDidChange)}setVisible(e){this.api._onDidVisibilityChange.fire({isVisible:e})}setActive(e){this.api._onDidActiveChange.fire({isActive:e})}init(e){e.maximumHeight&&(this._maximumHeight=e.maximumHeight),e.minimumHeight&&(this._minimumHeight=e.minimumHeight),e.maximumWidth&&(this._maximumWidth=e.maximumWidth),e.minimumWidth&&(this._minimumWidth=e.minimumWidth),this._priority=e.priority,this._snap=!!e.snap,super.init(e),typeof e.isVisible=="boolean"&&this.setVisible(e.isVisible)}applyConstraints(e){(typeof e.minimumWidth=="number"||typeof e.minimumWidth=="function")&&(this._minimumWidth=e.minimumWidth),(typeof e.minimumHeight=="number"||typeof e.minimumHeight=="function")&&(this._minimumHeight=e.minimumHeight),(typeof e.maximumWidth=="number"||typeof e.maximumWidth=="function")&&(this._maximumWidth=e.maximumWidth),(typeof e.maximumHeight=="number"||typeof e.maximumHeight=="function")&&(this._maximumHeight=e.maximumHeight),this.notifyConstraintsChanged()}notifyConstraintsChanged(){this._onDidChange.fire(void 0)}updateConstraints(){this.api._onDidConstraintsChange.fire({minimumWidth:this._evaluatedMinimumWidth,maximumWidth:this._evaluatedMaximumWidth,minimumHeight:this._evaluatedMinimumHeight,maximumHeight:this._evaluatedMaximumHeight})}toJSON(){let e=super.toJSON(),t=n=>n===Number.MAX_SAFE_INTEGER?void 0:n,i=n=>n<=0?void 0:n;return C(C({},e),{},{minimumHeight:i(this.minimumHeight),maximumHeight:t(this.maximumHeight),minimumWidth:i(this.minimumWidth),maximumWidth:t(this.maximumWidth),snap:this.snap,priority:this.priority})}};let ue="dockview: DockviewGroupPanelApiImpl not initialized";var wr=class extends Qt{get location(){if(!this._group)throw new Error(ue);return this._group.model.location}get boundingBox(){if(!this._group||this._group.model.location.type==="popout")return;let e=this.accessor.element.getBoundingClientRect(),t=this._group.element.getBoundingClientRect();return{left:t.left-e.left,top:t.top-e.top,width:t.width,height:t.height}}get locked(){if(!this._group)throw new Error(ue);return this._group.locked}set locked(e){if(!this._group)throw new Error(ue);this._group.locked=e}constructor(e,t){super(e,"__dockviewgroup__"),this.accessor=t,this._isApplyingSize=!1,this._onDidLocationChange=new m,this.onDidLocationChange=this._onDidLocationChange.event,this._onDidActivePanelChange=new m,this.onDidActivePanelChange=this._onDidActivePanelChange.event,this._onDidCollapsedChange=new m,this.onDidCollapsedChange=this._onDidCollapsedChange.event,this._onDidPeekChange=new m,this.onDidPeekChange=this._onDidPeekChange.event,this._onDidHeaderDirectionChange=new m,this.onDidHeaderDirectionChange=this._onDidHeaderDirectionChange.event,this.addDisposables(this._onDidLocationChange,this._onDidActivePanelChange,this._onDidCollapsedChange,this._onDidPeekChange,this._onDidHeaderDirectionChange,this._onDidVisibilityChange.event(i=>{if(i.isVisible&&this._pendingSize){let n=this._pendingSize;this._pendingSize=void 0,super.setSize(n)}}),this.onDidDimensionsChange(i=>{var n,o;let r=i.width!==((n=this._reportedSize)===null||n===void 0?void 0:n.width)||i.height!==((o=this._reportedSize)===null||o===void 0?void 0:o.height);this._reportedSize={width:i.width,height:i.height},r&&this.isVisible&&!this._isApplyingSize&&(this._pendingSize=void 0)}))}setSize(e){(typeof e.width=="number"||typeof e.height=="number")&&(this._pendingSize=C({},e));let t=this._isApplyingSize;this._isApplyingSize=!0;try{super.setSize(e)}finally{this._isApplyingSize=t}}close(){if(this._group)return this.accessor.removeGroup(this._group)}getWindow(){return this.location.type==="popout"?this.location.getWindow():globalThis.window}setHeaderPosition(e){if(!this._group)throw new Error(ue);this._group.model.headerPosition=e}getHeaderPosition(){if(!this._group)throw new Error(ue);return this._group.model.headerPosition}moveTo(e){if(!this._group)throw new Error(ue);this.accessor.withOrigin("api",()=>{var t,i,n,o;let r=(t=e.group)!==null&&t!==void 0?t:this.accessor.addGroup({direction:Ri((i=e.position)!==null&&i!==void 0?i:"right"),skipSetActive:(n=e.skipSetActive)!==null&&n!==void 0?n:!1});this.accessor.moveGroupOrPanel({from:{groupId:this._group.id},to:{group:r,position:e.group&&(o=e.position)!==null&&o!==void 0?o:"center",index:e.index},skipSetActive:e.skipSetActive})})}maximize(){if(!this._group)throw new Error(ue);this.location.type==="grid"&&this.accessor.maximizeGroup(this._group)}isMaximized(){if(!this._group)throw new Error(ue);return this.accessor.isMaximizedGroup(this._group)}exitMaximized(){if(!this._group)throw new Error(ue);this.isMaximized()&&this.accessor.exitMaximizedGroup()}collapse(){this._group&&this.accessor.setEdgeGroupCollapsed(this._group,!0)}expand(){this._group&&this.accessor.setEdgeGroupCollapsed(this._group,!1)}isCollapsed(){return this._group?this.accessor.isEdgeGroupCollapsed(this._group):!1}isPeeking(){return this._group?this.accessor.isEdgeGroupPeeking(this._group):!1}setAutoHide(e){this._group&&this.accessor.setEdgeGroupAutoHide(this._group,e)}isAutoHide(){return this._group?this.accessor.isEdgeGroupAutoHide(this._group):!1}initialize(e){this._group=e}};let Dr=100,yr=100;var Ne=class extends sn{get minimumWidth(){var e;if(typeof this._explicitConstraints.minimumWidth=="number")return this._explicitConstraints.minimumWidth;let t=(e=this.activePanel)===null||e===void 0?void 0:e.minimumWidth;return typeof t=="number"?t:super.__minimumWidth()}get minimumHeight(){var e;if(typeof this._explicitConstraints.minimumHeight=="number")return this._explicitConstraints.minimumHeight;let t=(e=this.activePanel)===null||e===void 0?void 0:e.minimumHeight;return typeof t=="number"?t:super.__minimumHeight()}get maximumWidth(){var e;if(typeof this._explicitConstraints.maximumWidth=="number")return this._explicitConstraints.maximumWidth;let t=(e=this.activePanel)===null||e===void 0?void 0:e.maximumWidth;return typeof t=="number"?t:super.__maximumWidth()}get maximumHeight(){var e;if(typeof this._explicitConstraints.maximumHeight=="number")return this._explicitConstraints.maximumHeight;let t=(e=this.activePanel)===null||e===void 0?void 0:e.maximumHeight;return typeof t=="number"?t:super.__maximumHeight()}get panels(){return this._model.panels}get activePanel(){return this._model.activePanel}get size(){return this._model.size}get model(){return this._model}get locked(){return this._model.locked}set locked(e){this._model.locked=e}get header(){return this._model.header}constructor(e,t,i){var n,o,r,s,a,d;super(t,"groupview_default",{minimumHeight:(n=(o=i.constraints)===null||o===void 0?void 0:o.minimumHeight)!==null&&n!==void 0?n:yr,minimumWidth:(r=(s=i.constraints)===null||s===void 0?void 0:s.minimumWidth)!==null&&r!==void 0?r:Dr,maximumHeight:(a=i.constraints)===null||a===void 0?void 0:a.maximumHeight,maximumWidth:(d=i.constraints)===null||d===void 0?void 0:d.maximumWidth},new wr(t,e)),this._explicitConstraints={},this.api.initialize(this),this._model=new rn(this.element,e,t,i,this),this._lastConstraints=this.currentConstraints(),this.addDisposables(this.model.onDidActivePanelChange(l=>{this.api._onDidActivePanelChange.fire(l),this.notifyIfConstraintsChanged()}),this.model.onDidRemovePanel(()=>{this.notifyIfConstraintsChanged()}))}applyConstraints(e){e.minimumWidth!==void 0&&(this._explicitConstraints.minimumWidth=typeof e.minimumWidth=="function"?e.minimumWidth():e.minimumWidth),e.minimumHeight!==void 0&&(this._explicitConstraints.minimumHeight=typeof e.minimumHeight=="function"?e.minimumHeight():e.minimumHeight),e.maximumWidth!==void 0&&(this._explicitConstraints.maximumWidth=typeof e.maximumWidth=="function"?e.maximumWidth():e.maximumWidth),e.maximumHeight!==void 0&&(this._explicitConstraints.maximumHeight=typeof e.maximumHeight=="function"?e.maximumHeight():e.maximumHeight),super.applyConstraints(e),this._lastConstraints=this.currentConstraints()}currentConstraints(){return{minimumWidth:this.minimumWidth,maximumWidth:this.maximumWidth,minimumHeight:this.minimumHeight,maximumHeight:this.maximumHeight}}notifyIfConstraintsChanged(){let e=this._lastConstraints,t=this.currentConstraints();e.minimumWidth===t.minimumWidth&&e.maximumWidth===t.maximumWidth&&e.minimumHeight===t.minimumHeight&&e.maximumHeight===t.maximumHeight||(this._lastConstraints=t,this.notifyConstraintsChanged())}focus(){this.api.isActive||this.api.setActive(),super.focus()}initialize(){this._model.initialize()}setActive(e){super.setActive(e),this.model.setActive(e)}layout(e,t){super.layout(e,t),this.model.layout(e,t)}relayout(){this.model.relayout()}getComponent(){return this._model}toJSON(){return this.model.toJSON()}};let xr={name:"dark",className:"dockview-theme-dark",colorScheme:"dark"},Sr={name:"light",className:"dockview-theme-light",colorScheme:"light"},Cr={name:"visualStudio",className:"dockview-theme-vs",colorScheme:"dark",edgeGroupCollapsedSize:22},an={name:"abyss",className:"dockview-theme-abyss",colorScheme:"dark",tabGroupIndicator:"none"},kr={name:"dracula",className:"dockview-theme-dracula",colorScheme:"dark"},Gr={name:"abyssSpaced",className:"dockview-theme-abyss-spaced",colorScheme:"dark",gap:10,edgeGroupCollapsedSize:44,dndOverlayMounting:"absolute",dndPanelOverlay:"group",dndTabIndicator:"line",dndOverlayBorder:"2px solid var(--dv-active-sash-color)"},Pr={name:"lightSpaced",className:"dockview-theme-light-spaced",colorScheme:"light",gap:10,edgeGroupCollapsedSize:44,dndOverlayMounting:"absolute",dndPanelOverlay:"group",dndTabIndicator:"line",dndOverlayBorder:"2px solid var(--dv-active-sash-color)"},zr={name:"nord",className:"dockview-theme-nord",colorScheme:"dark"},Tr={name:"nordSpaced",className:"dockview-theme-nord-spaced",colorScheme:"dark",gap:10,edgeGroupCollapsedSize:44,dndOverlayMounting:"absolute",dndPanelOverlay:"group",dndTabIndicator:"line",dndOverlayBorder:"2px solid var(--dv-active-sash-color)"},Ar={name:"catppuccinMocha",className:"dockview-theme-catppuccin-mocha",colorScheme:"dark"},Er={name:"catppuccinMochaSpaced",className:"dockview-theme-catppuccin-mocha-spaced",colorScheme:"dark",gap:10,edgeGroupCollapsedSize:44,dndOverlayMounting:"absolute",dndPanelOverlay:"group",dndTabIndicator:"line",dndOverlayBorder:"2px solid var(--dv-active-sash-color)"},Ir={name:"monokai",className:"dockview-theme-monokai",colorScheme:"dark"},Or={name:"solarizedLight",className:"dockview-theme-solarized-light",colorScheme:"light"},Mr={name:"solarizedLightSpaced",className:"dockview-theme-solarized-light-spaced",colorScheme:"light",gap:10,edgeGroupCollapsedSize:44,dndOverlayMounting:"absolute",dndPanelOverlay:"group",dndTabIndicator:"line",dndOverlayBorder:"2px solid var(--dv-active-sash-color)"},Lr={name:"githubDark",className:"dockview-theme-github-dark",colorScheme:"dark"},Rr={name:"githubDarkSpaced",className:"dockview-theme-github-dark-spaced",colorScheme:"dark",gap:10,edgeGroupCollapsedSize:44,dndOverlayMounting:"absolute",dndPanelOverlay:"group",dndTabIndicator:"line",dndOverlayBorder:"2px solid var(--dv-active-sash-color)"},$r={name:"githubLight",className:"dockview-theme-github-light",colorScheme:"light"},Nr={name:"githubLightSpaced",className:"dockview-theme-github-light-spaced",colorScheme:"light",gap:10,edgeGroupCollapsedSize:44,dndOverlayMounting:"absolute",dndPanelOverlay:"group",dndTabIndicator:"line",dndOverlayBorder:"2px solid var(--dv-active-sash-color)"};var Vr=class extends Qt{get location(){return this.group.api.location}get title(){return this.panel.title}get isPinned(){return this.panel.isPinned&&this.accessor.isPinningActive}get isGroupActive(){return this.group.isActive}get renderer(){return this.panel.renderer}set group(e){if(this._group!==e){let t=this._group.isActive;this._group=e,this._onDidGroupChange.fire({}),this.setupGroupEventListeners(),t!==this.isGroupActive&&this._onDidActiveGroupChange.fire({isActive:this.isGroupActive}),this.fireLocationChange()}}get group(){return this._group}get tabComponent(){return this._tabComponent}constructor(e,t,i,n,o){super(e.id,n),this.panel=e,this.accessor=i,this._onDidTitleChange=new m,this.onDidTitleChange=this._onDidTitleChange.event,this._onDidChangePinned=new m,this.onDidChangePinned=this._onDidChangePinned.event,this._onDidActiveGroupChange=new m,this.onDidActiveGroupChange=this._onDidActiveGroupChange.event,this._onDidGroupChange=new m,this.onDidGroupChange=this._onDidGroupChange.event,this._onDidRendererChange=new m,this.onDidRendererChange=this._onDidRendererChange.event,this._onDidLocationChange=new m,this.onDidLocationChange=this._onDidLocationChange.event,this.groupEventsDisposable=new B,this._tabComponent=o,this.initialize(e),this._group=t,this.setupGroupEventListeners(),this.addDisposables(this.groupEventsDisposable,this._onDidRendererChange,this._onDidTitleChange,this._onDidChangePinned,this._onDidGroupChange,this._onDidActiveGroupChange,this._onDidLocationChange)}getWindow(){return this.group.api.getWindow()}setActive(){this.accessor.withOrigin("api",()=>super.setActive())}moveTo(e){let t=Ae(e);this.accessor.withOrigin("api",()=>{var i,n;return this.accessor.moveGroupOrPanel({from:{groupId:this._group.id,panelId:this.panel.id},to:{group:(i=e.group)!==null&&i!==void 0?i:this._group,position:e.group&&(n=e.position)!==null&&n!==void 0?n:"center",at:t},skipSetActive:e.skipSetActive})})}setTitle(e){this.panel.setTitle(e)}setPinned(e){this.accessor.setPanelPinned(this.panel,e)}setRenderer(e){this.panel.setRenderer(e)}close(){this.group.model.closePanel(this.panel)}maximize(){this.group.api.maximize()}isMaximized(){return this.group.api.isMaximized()}exitMaximized(){this.group.api.exitMaximized()}fireLocationChange(){this.accessor.deferLocationChange(this,()=>{this.isDisposed||this._onDidLocationChange.fire({location:this.location})})}setupGroupEventListeners(){let e=this.isGroupActive;this.groupEventsDisposable.value=new P(this.group.api.onDidVisibilityChange(t=>{let i=!t.isVisible&&this.isVisible,n=t.isVisible&&!this.isVisible,o=this.group.model.isPanelActive(this.panel);(i||n&&o)&&this._onDidVisibilityChange.fire(t)}),this.group.api.onDidLocationChange(()=>{this.group===this.panel.group&&this.fireLocationChange()}),this.group.api.onDidActiveChange(()=>{this.group===this.panel.group&&e!==this.isGroupActive&&(e=this.isGroupActive,this._onDidActiveGroupChange.fire({isActive:this.isGroupActive}))}))}},be=class extends P{get params(){return this._params}get title(){return this._title}get isPinned(){return this._pinned}get group(){return this._group}get renderer(){var e;return(e=this._renderer)!==null&&e!==void 0?e:this.accessor.renderer}get minimumWidth(){return this._minimumWidth}get minimumHeight(){return this._minimumHeight}get maximumWidth(){return this._maximumWidth}get maximumHeight(){return this._maximumHeight}constructor(e,t,i,n,o,r,s,a){super(),this.id=e,this.accessor=n,this.containerApi=o,this.view=s,this._pinned=!1,this._renderer=a.renderer,this._group=r,this._minimumWidth=a.minimumWidth,this._minimumHeight=a.minimumHeight,this._maximumWidth=a.maximumWidth,this._maximumHeight=a.maximumHeight,this.api=new Vr(this,this._group,n,t,i),this.addDisposables(this.api.onActiveChange(()=>{n.setActivePanel(this)}),this.api.onDidSizeChange(d=>{this.group.api.setSize(d)}),this.api.onDidRendererChange(()=>{this.group.model.rerender(this)}))}init(e){this._params=e.params,this.view.init(C(C({},e),{},{api:this.api,containerApi:this.containerApi})),this.setTitle(e.title)}focus(){let e=new Vi;this.api._onWillFocus.fire(e),!e.defaultPrevented&&(this.api.isActive||this.api.setActive())}toJSON(){return{id:this.id,contentComponent:this.view.contentComponent,tabComponent:this.view.tabComponent,params:Object.keys(this._params||{}).length>0?this._params:void 0,title:this.title,renderer:this._renderer,minimumHeight:this._minimumHeight,maximumHeight:this._maximumHeight,minimumWidth:this._minimumWidth,maximumWidth:this._maximumWidth,pinned:this._pinned?!0:void 0}}setTitle(e){e!==this.title&&(this._title=e,this.view.setTitle(e),this.api._onDidTitleChange.fire({title:e}))}setPinned(e){if(this._pinned===e)return;let t=this.api.isPinned;this._pinned=e,this.api.isPinned!==t&&this.api._onDidChangePinned.fire({isPinned:this.api.isPinned})}setRenderer(e){e!==this.renderer&&(this._renderer=e,this.api._onDidRendererChange.fire({renderer:e}))}update(e){this._params=C(C({},this._params),e.params);for(let t of Object.keys(e.params))e.params[t]===void 0&&delete this._params[t];this.view.update({params:this._params})}updateFromStateModel(e){var t,i,n,o;this._maximumHeight=e.maximumHeight,this._minimumHeight=e.minimumHeight,this._maximumWidth=e.maximumWidth,this._minimumWidth=e.minimumWidth,this._params=(t=e.params)!==null&&t!==void 0?t:{},this.view.update({params:this._params}),this.setTitle((i=e.title)!==null&&i!==void 0?i:this.id),this.setRenderer((n=e.renderer)!==null&&n!==void 0?n:this.accessor.renderer),this.setPinned((o=e.pinned)!==null&&o!==void 0?o:!1)}updateParentGroup(e,t){this._group=e,this.api.group=this._group;let i=this._group.model.isPanelActive(this),n=this.group.api.isActive&&i;t?.skipSetActive||this.api.isActive!==n&&this.api._onDidActiveChange.fire({isActive:this.group.api.isActive&&i}),this.api.isVisible!==i&&this.api._onDidVisibilityChange.fire({isVisible:i})}runEvents(){let e=this._group.model.isPanelActive(this),t=this.group.api.isActive&&e;this.api.isActive!==t&&this.api._onDidActiveChange.fire({isActive:this.group.api.isActive&&e}),this.api.isVisible!==e&&this.api._onDidVisibilityChange.fire({isVisible:e})}layout(e,t){this.api._onDidDimensionChange.fire({width:e,height:t}),this.view.layout(e,t)}dispose(){this.api.dispose(),this.view.dispose()}},ei=class extends P{get element(){return this._element}constructor(){super(),this._messages=Ze,this._element=document.createElement("div"),this._element.className="dv-default-tab",this._content=document.createElement("div"),this._content.className="dv-default-tab-content",this.action=document.createElement("div"),this.action.className="dv-default-tab-action",this.action.setAttribute("role","button"),this.action.setAttribute("tabindex","-1");let e=Yi();e.setAttribute("aria-hidden","true"),this.action.appendChild(e),this._element.appendChild(this._content),this._element.appendChild(this.action),this.render()}init(e){var t;this._title=e.title,this._messages=(t=e.containerApi.messages)!==null&&t!==void 0?t:Ze,this.addDisposables(e.api.onDidTitleChange(i=>{this._title=i.title,this.render()}),z(this.action,"pointerdown",i=>{i.preventDefault()}),z(this.action,"click",i=>{i.defaultPrevented||(i.preventDefault(),e.api.close())})),this.render()}render(){if(this._content.textContent!==this._title){var e;this._content.textContent=(e=this._title)!==null&&e!==void 0?e:""}this.action.setAttribute("aria-label",this._title?this._messages.closeTab(this._title):this._messages.closeTabPlain())}},dn=class{get content(){return this._content}get tab(){return this._tab}constructor(e,t,i,n){this.accessor=e,this.id=t,this.contentComponent=i,this.tabComponent=n,this._content=this.createContentComponent(this.id,i),this._tab=this.createTabComponent(this.id,n)}createTabRenderer(e){let t=this.createTabComponent(this.id,this.tabComponent);if(this._params&&t.init(C(C({},this._params),{},{tabLocation:e})),this._updateEvent){var i;(i=t.update)===null||i===void 0||i.call(t,this._updateEvent)}return t}init(e){this._params=e,this.content.init(e),this.tab.init(C(C({},e),{},{tabLocation:"header"}))}setTitle(e){this._params&&(this._params.title=e)}layout(e,t){var i,n;(i=(n=this.content).layout)===null||i===void 0||i.call(n,e,t)}update(e){var t,i,n,o;this._updateEvent=e,(t=(i=this.content).update)===null||t===void 0||t.call(i,e),(n=(o=this.tab).update)===null||n===void 0||n.call(o,e)}dispose(){var e,t,i,n;(e=(t=this.content).dispose)===null||e===void 0||e.call(t),(i=(n=this.tab).dispose)===null||i===void 0||i.call(n)}createContentComponent(e,t){return this.accessor.options.createComponent({id:e,name:t})}createTabComponent(e,t){let i=t??this.accessor.options.defaultTabComponent;if(i){if(this.accessor.options.createTabComponent){let n=this.accessor.options.createTabComponent({id:e,name:i});return n||new ei}console.warn(`dockview: tabComponent '${t}' was not found. falling back to the default tab.`)}return new ei}},ln=class{constructor(e){this.accessor=e}fromJSON(e,t){var i,n;let o=e.id,r=e.params,s=e.title,a=e.view,d=a?a.content.id:(i=e.contentComponent)!==null&&i!==void 0?i:"unknown",l=a?(n=a.tab)===null||n===void 0?void 0:n.id:e.tabComponent,h=new dn(this.accessor,o,d,l),c=new be(o,d,l,this.accessor,new Ke(this.accessor),t,h,{renderer:e.renderer,minimumWidth:e.minimumWidth,minimumHeight:e.minimumHeight,maximumWidth:e.maximumWidth,maximumHeight:e.maximumHeight});return c.init({title:s??o,params:r??{}}),e.pinned&&c.setPinned(!0),c}},Wr=class extends P{get element(){return this._element}constructor(){super(),this._element=document.createElement("div"),this._element.className="dv-watermark"}init(e){}},Hr=class{constructor(){this._orderedList=[]}push(e){this._orderedList=[...this._orderedList.filter(t=>t!==e),e],this.update()}destroy(e){this._orderedList=this._orderedList.filter(t=>t!==e),this.update()}update(){for(let e=0;e<this._orderedList.length;e++)this._orderedList[e].setAttribute("aria-level",`${e}`),this._orderedList[e].style.zIndex=`calc(var(--dv-overlay-z-index, 999) + ${e*2})`}};let dt=new Hr;function ti(e){return e.width>0&&e.height>0}var ii=class ye extends P{set minimumInViewportWidth(t){this.options.minimumInViewportWidth=t}set minimumInViewportHeight(t){this.options.minimumInViewportHeight=t}get element(){return this._element}get isVisible(){return this._isVisible}get headerHeight(){var t,i;return(t=(i=this.options.header)===null||i===void 0?void 0:i.offsetHeight)!==null&&t!==void 0?t:0}constructor(t){super(),this.options=t,this._element=document.createElement("div"),this._onDidChange=new m,this.onDidChange=this._onDidChange.event,this._onDidChangeEnd=new m,this.onDidChangeEnd=this._onDidChangeEnd.event,this._onDidStartMoving=new m,this.onDidStartMoving=this._onDidStartMoving.event,this._dragMove=new B,this._dragCancelled=!1,this.addDisposables(this._onDidChange,this._onDidChangeEnd,this._onDidStartMoving,this._dragMove),this._element.className="dv-resize-container",this._element.setAttribute("role","dialog"),this._element.setAttribute("aria-modal","false"),this._isVisible=!0,this.setupResize("top"),this.setupResize("bottom"),this.setupResize("left"),this.setupResize("right"),this.setupResize("topleft"),this.setupResize("topright"),this.setupResize("bottomleft"),this.setupResize("bottomright"),this.options.header&&(x(this._element,"dv-resize-container-with-titlebar",!0),this._element.appendChild(this.options.header)),this._element.appendChild(this.options.content),this.options.container.appendChild(this._element),this.setBounds(C(C(C(C({height:this.options.height,width:this.options.width},"top"in this.options&&{top:this.options.top}),"bottom"in this.options&&{bottom:this.options.bottom}),"left"in this.options&&{left:this.options.left}),"right"in this.options&&{right:this.options.right})),dt.push(this._element)}setVisible(t){t!==this.isVisible&&(this._isVisible=t,x(this.element,"dv-hidden",!this.isVisible))}bringToFront(){dt.push(this._element)}setBounds(t={}){typeof t.height=="number"&&(this._element.style.height=`${t.height}px`),typeof t.width=="number"&&(this._element.style.width=`${t.width}px`),"top"in t&&typeof t.top=="number"&&(this._element.style.top=`${t.top}px`,this._element.style.bottom="auto",this.verticalAlignment="top"),"bottom"in t&&typeof t.bottom=="number"&&(this._element.style.bottom=`${t.bottom}px`,this._element.style.top="auto",this.verticalAlignment="bottom"),"left"in t&&typeof t.left=="number"&&(this._element.style.left=`${t.left}px`,this._element.style.right="auto",this.horiziontalAlignment="left"),"right"in t&&typeof t.right=="number"&&(this._element.style.right=`${t.right}px`,this._element.style.left="auto",this.horiziontalAlignment="right");let i=this.options.container.getBoundingClientRect(),n=this._element.getBoundingClientRect();if(!ti(i)||!ti(n)){this._onDidChange.fire();return}let o=Math.max(0,this.getMinimumWidth(n.width)),r=Math.max(0,this.getMinimumHeight(n.height));if(this.verticalAlignment==="top"){let s=F(n.top-i.top,-r,Math.max(0,i.height-n.height+r));this._element.style.top=`${s}px`,this._element.style.bottom="auto"}if(this.verticalAlignment==="bottom"){let s=F(i.bottom-n.bottom,-r,Math.max(0,i.height-n.height+r));this._element.style.bottom=`${s}px`,this._element.style.top="auto"}if(this.horiziontalAlignment==="left"){let s=F(n.left-i.left,-o,Math.max(0,i.width-n.width+o));this._element.style.left=`${s}px`,this._element.style.right="auto"}if(this.horiziontalAlignment==="right"){let s=F(i.right-n.right,-o,Math.max(0,i.width-n.width+o));this._element.style.right=`${s}px`,this._element.style.left="auto"}this._onDidChange.fire()}toJSON(){let t=this.options.container.getBoundingClientRect(),i=this._element.getBoundingClientRect(),n={};return this.verticalAlignment==="top"?n.top=Number.parseFloat(this._element.style.top):this.verticalAlignment==="bottom"?n.bottom=Number.parseFloat(this._element.style.bottom):n.top=i.top-t.top,this.horiziontalAlignment==="left"?n.left=Number.parseFloat(this._element.style.left):this.horiziontalAlignment==="right"?n.right=Number.parseFloat(this._element.style.right):n.left=i.left-t.left,ti(i)?(n.width=i.width,n.height=i.height):(n.width=Number.parseFloat(this._element.style.width)||0,n.height=Number.parseFloat(this._element.style.height)||0),n}cancelPendingDrag(){this._dragMove.value&&(this._dragCancelled=!0,x(this._element,"dv-resize-container-dragging",!1),this._dragMove.value=O.NONE)}setupDrag(t,i){let n=(o,r)=>{var s,a,d;let l=null,h=!1;this._dragCancelled=!1;let c=this.options.transformDragPosition?(s=(a=(d=this.options).getSiblingBoxes)===null||a===void 0?void 0:a.call(d))!==null&&s!==void 0?s:[]:[],v=Me();if(o&&typeof r=="number"&&typeof o.setPointerCapture=="function")try{o.setPointerCapture(r)}catch{}let p=()=>{x(this._element,"dv-resize-container-dragging",!1),this._dragMove.value=O.NONE,this._onDidChangeEnd.fire()};this._dragMove.value=new P({dispose:()=>{if(v.release(),o&&typeof r=="number"&&typeof o.releasePointerCapture=="function")try{o.releasePointerCapture(r)}catch{}}},z(globalThis.window,"pointermove",g=>{var u;if(this._dragCancelled)return;let b=this.options.container.getBoundingClientRect(),_=g.clientX-b.left,w=g.clientY-b.top;x(this._element,"dv-resize-container-dragging",!0);let f=this._element.getBoundingClientRect();(u=l)!==null&&u!==void 0||(l={x:g.clientX-f.left,y:g.clientY-f.top});let G=Math.max(0,this.getMinimumWidth(f.width)),k=Math.max(0,this.getMinimumHeight(f.height)),I=w-l.y,S=_-l.x;if(this.options.transformDragPosition){let W=this.options.transformDragPosition({proposed:{top:I,left:S,width:f.width,height:f.height},container:{width:b.width,height:b.height},others:c,modifiers:{altKey:g.altKey,ctrlKey:g.ctrlKey,metaKey:g.metaKey,shiftKey:g.shiftKey}});W&&(I=W.top,S=W.left)}let y=Math.max(0,b.height-f.height+k),E=Math.max(0,b.width-f.width+G),T=F(I,-k,y),A=F(b.height-f.height-I,-k,y),V=F(S,-G,E),M=F(b.width-f.width-S,-G,E),H={};T<=A?H.top=T:H.bottom=A,V<=M?H.left=V:H.right=M,this.setBounds(H),h||(h=!0,this._onDidStartMoving.fire())}),z(globalThis.window,"pointerup",p),z(globalThis.window,"pointercancel",p))};this.addDisposables(z(t,"pointerdown",o=>{if(o.defaultPrevented){o.preventDefault();return}fi(o)||n(t,o.pointerId)}),z(this.options.content,"pointerdown",o=>{o.defaultPrevented||fi(o)||o.shiftKey&&n(this.options.content,o.pointerId)}),z(this.options.content,"pointerdown",()=>{dt.push(this._element)},!0)),i?.inDragMode&&n()}setupResize(t){let i=document.createElement("div");i.className=`dv-resize-handle-${t}`,this._element.appendChild(i);let n=new B;this.addDisposables(n,z(i,"pointerdown",o=>{o.preventDefault();let r=null,s=Me(),a=o.pointerId;if(typeof i.setPointerCapture=="function")try{i.setPointerCapture(a)}catch{}let d=()=>{n.dispose(),this._onDidChangeEnd.fire()};n.value=new P(z(globalThis.window,"pointermove",l=>{var h;let c=this.options.container.getBoundingClientRect(),v=this._element.getBoundingClientRect(),p=l.clientY-c.top,g=l.clientX-c.left;(h=r)!==null&&h!==void 0||(r={originalY:p,originalHeight:v.height,originalX:g,originalWidth:v.width});let u,b,_,w,f,G,k=()=>{let T=r.originalY+r.originalHeight>c.height?Math.max(0,c.height-ye.MINIMUM_HEIGHT):Math.max(0,r.originalY+r.originalHeight-ye.MINIMUM_HEIGHT);u=F(p,0,T),_=r.originalY+r.originalHeight-u,b=c.height-u-_},I=()=>{u=r.originalY-r.originalHeight;let T=u<0&&typeof this.options.minimumInViewportHeight=="number"?-u+this.options.minimumInViewportHeight:ye.MINIMUM_HEIGHT,A=c.height-Math.max(0,u);_=F(p-u,T,A),b=c.height-u-_},S=()=>{let T=r.originalX+r.originalWidth>c.width?Math.max(0,c.width-ye.MINIMUM_WIDTH):Math.max(0,r.originalX+r.originalWidth-ye.MINIMUM_WIDTH);w=F(g,0,T),G=r.originalX+r.originalWidth-w,f=c.width-w-G},y=()=>{w=r.originalX-r.originalWidth;let T=w<0&&typeof this.options.minimumInViewportWidth=="number"?-w+this.options.minimumInViewportWidth:ye.MINIMUM_WIDTH,A=c.width-Math.max(0,w);G=F(g-w,T,A),f=c.width-w-G};switch(t){case"top":k();break;case"bottom":I();break;case"left":S();break;case"right":y();break;case"topleft":k(),S();break;case"topright":k(),y();break;case"bottomleft":I(),S();break;case"bottomright":I(),y();break}let E={};u<=b?E.top=u:E.bottom=b,w<=f?E.left=w:E.right=f,E.height=_,E.width=G,this.setBounds(E)}),{dispose:()=>{if(s.release(),typeof i.releasePointerCapture=="function")try{i.releasePointerCapture(a)}catch{}}},z(globalThis.window,"pointerup",d),z(globalThis.window,"pointercancel",d))}))}getMinimumWidth(t){return typeof this.options.minimumInViewportWidth=="number"?t-this.options.minimumInViewportWidth:0}getMinimumHeight(t){return typeof this.options.minimumInViewportHeight=="number"?t-this.options.minimumInViewportHeight:0}dispose(){dt.destroy(this._element),this._element.remove(),super.dispose()}};ii.MINIMUM_HEIGHT=20,ii.MINIMUM_WIDTH=20;var Fr=class extends P{get element(){return this._element}get group(){return this._group}setGroup(e){this._group=e}constructor(e,t){super(),this.accessor=e,this._onDragStart=new m,this.onDragStart=this._onDragStart.event,this._group=t,this._element=document.createElement("div"),this._element.className="dv-floating-titlebar",this.addDisposables(this._onDragStart,z(this._element,"pointerdown",()=>{this.accessor.doSetGroupActive(this._group)}),z(this._element,"pointerdown",i=>{i.shiftKey&&bi(i)},!0)),this.dragSource=new Zi({element:this._element,accessor:this.accessor,group:()=>this._group}),this.addDisposables(this.dragSource,this.dragSource.onDragStart(i=>{this._onDragStart.fire(i)}))}updateDragAndDropState(){this.dragSource.updateDragAndDropState()}};function he(e){return{moduleName:e.name,options:e.options,services:{[e.serviceKey]:e.create},init:e.init?(t,i)=>e.init(t,i[e.serviceKey]):void 0,dependsOn:e.dependsOn}}let Br=new Set(["AdvancedOverflow","AutoEdgeGroup","AutoHideEdgeGroup","DndCompass","KeyboardDocking","KeyboardNavigation","LayoutHistory","License","MultiRowTabs","PinnedTabs","SmartGuides"]),hn=new Set;function cn(e,t){let i=t===void 0?[]:[].concat(t),n=i.map(s=>`\`${s}\``).join(", "),o=i.length>1?"require":"requires",r=i.length?`${n} ${o} the "${e}" module`:`The "${e}" module is required`;return Br.has(e)?`dockview: ${r}, which ships in dockview-enterprise.

  npm install dockview-enterprise
  import 'dockview-enterprise'; // self-registers every enterprise module
`:`dockview: ${r}, but it is not registered.`}function vn(e,t){let i=`${e}|${(t===void 0?[]:[].concat(t)).join("|")}`;hn.has(i)||(hn.add(i),console.error(cn(e,t)))}function ee(e,t,i){if(e!==void 0)return e;vn(t,i)}var Ur=class{constructor(){this._modules=new Map,this._services={},this._initDisposables=[]}get services(){return this._services}register(e){if(!this._modules.has(e.moduleName)){if(e.dependsOn)for(let t of e.dependsOn)this.register(t);this._modules.set(e.moduleName,e)}}initialize(e){for(let t of this._modules.values())if(t.services)for(let[i,n]of Object.entries(t.services))this._services[i]=n(e)}postConstruct(e){for(let t of this._modules.values())t.init&&this._initDisposables.push(t.init(e,this._services))}has(e){return this._modules.has(e)}dispose(){for(let e of this._initDisposables)e.dispose();this._initDisposables.length=0;for(let e of Object.values(this._services))e!==void 0&&typeof e.dispose=="function"&&e.dispose()}};let lt=[];function Yr(e){for(let t of e)lt.some(i=>i.moduleName===t.moduleName)||lt.push(t)}function pn(){return[...lt]}function Jr(){lt.length=0}let Xr=[{optionKey:"smartGuides",reason:"smartGuides",moduleName:"SmartGuides",when:e=>!!e.smartGuides&&e.smartGuides.enabled!==!1},{optionKey:"layoutHistory",reason:"layoutHistory.enabled: true",moduleName:"LayoutHistory",when:e=>{var t;return((t=e.layoutHistory)===null||t===void 0?void 0:t.enabled)===!0}},{optionKey:"pinnedTabs",reason:"pinnedTabs.enabled: true",moduleName:"PinnedTabs",when:e=>{var t;return((t=e.pinnedTabs)===null||t===void 0?void 0:t.enabled)===!0}},{optionKey:"overflow",reason:"overflow.mode: 'wrap'",moduleName:"MultiRowTabs",when:e=>{var t;return((t=e.overflow)===null||t===void 0?void 0:t.mode)==="wrap"}},{optionKey:"overflow",reason:"overflow.maxRows",moduleName:"MultiRowTabs",when:e=>{var t;return((t=e.overflow)===null||t===void 0?void 0:t.maxRows)!=null}},{optionKey:"overflow",reason:"overflow.search",moduleName:"AdvancedOverflow",when:e=>{var t;return!!(!((t=e.overflow)===null||t===void 0)&&t.search)}},{optionKey:"overflow",reason:"overflow.mru",moduleName:"AdvancedOverflow",when:e=>{var t;return!!(!((t=e.overflow)===null||t===void 0)&&t.mru)}},{optionKey:"autoHideEdgeGroups",reason:"autoHideEdgeGroups",moduleName:"AutoHideEdgeGroup",when:e=>Qe(e.autoHideEdgeGroups)},{optionKey:"dockToEdgeGroups",reason:"dockToEdgeGroups",moduleName:"AutoEdgeGroup",when:e=>Qe(e.dockToEdgeGroups)},{optionKey:"dndCompass",reason:"dndCompass",moduleName:"DndCompass",when:e=>!!e.dndCompass},{optionKey:"keyboardNavigation",reason:"keyboardNavigation",moduleName:"KeyboardNavigation",when:e=>!!e.keyboardNavigation}];function Zr(e,t){let i=new Map;for(let n of Xr){if(!n.when(e)||t(n.moduleName))continue;let o=i.get(n.moduleName);o?o.push(n.reason):i.set(n.moduleName,[n.reason])}for(let[n,o]of i)vn(n,o)}let fe={left:100,top:100,width:300,height:300};var Kr=class extends P{get group(){return this._group}setTitleBar(e){this._titleBar=e}setAnchorGroup(e){var t;this._group=e,(t=this._titleBar)===null||t===void 0||t.setGroup(e),this._onDidChangeAnchorGroup.fire(e)}constructor(e,t,i){super(),this.overlay=t,this.gridview=i,this._onDidChangeAnchorGroup=new m,this.onDidChangeAnchorGroup=this._onDidChangeAnchorGroup.event,this._group=e,this.addDisposables(this._onDidChangeAnchorGroup,t,{dispose:()=>this.gridview.dispose()})}position(e){this.overlay.setBounds(e)}},qr=class{get floatingGroups(){return this._floatingGroups}constructor(e){this._floatingGroups=[],this._host=e}add(e,t,i){let n=new Kr(e,t,i),o=new P((()=>{let d=-1,l=-1;return _e(i.element,h=>{let c=Math.round(h.contentRect.width),v=Math.round(h.contentRect.height);c===d&&v===l||(d=c,l=v,i.layout(c,v))})})()),r=d=>{var l;let h=(l=d.activePanel)===null||l===void 0?void 0:l.title;h?t.element.setAttribute("aria-label",h):t.element.removeAttribute("aria-label")},s=new B,a=d=>{r(d),s.value=new P(d.api.onDidActiveChange(l=>{l.isActive&&t.bringToFront()}),d.api.onDidActivePanelChange(()=>r(d)),d.onDidChange(l=>{t.setBounds({height:typeof l?.height=="number"?l.height+t.headerHeight:l?.height,width:l?.width})}))};return a(e),n.addDisposables(s,n.onDidChangeAnchorGroup(d=>a(d)),t.onDidChange(()=>{i.layout(i.width,i.height)}),t.onDidChangeEnd(()=>{this._host.fireLayoutChange("geometry")}),{dispose:()=>{o.dispose(),Ci(this._floatingGroups,n),e.model.location={type:"grid"}}}),this._floatingGroups.push(n),n}findByGroup(e){return this._floatingGroups.find(t=>t.group===e||t.gridview.element.contains(e.element))}serialize(){return this._floatingGroups.map(e=>{let t=e.gridview.serialize(),i=e.overlay.toJSON(),n=t.root;return n.type==="branch"&&n.data.length===1&&n.data[0].type==="leaf"?{data:n.data[0].data,position:i}:{grid:t,position:i}})}constrainBounds(){for(let e of this._floatingGroups)e.overlay.setBounds()}updateBounds(e){if("floatingGroupBounds"in e)for(let n of this._floatingGroups){switch(e.floatingGroupBounds){case"boundedWithinViewport":n.overlay.minimumInViewportHeight=void 0,n.overlay.minimumInViewportWidth=void 0;break;case void 0:n.overlay.minimumInViewportHeight=100,n.overlay.minimumInViewportWidth=100;break;default:var t,i;n.overlay.minimumInViewportHeight=(t=e.floatingGroupBounds)===null||t===void 0?void 0:t.minimumHeightWithinViewport,n.overlay.minimumInViewportWidth=(i=e.floatingGroupBounds)===null||i===void 0?void 0:i.minimumWidthWithinViewport}n.overlay.setBounds()}}disposeAll(){for(let e of[...this._floatingGroups])e.dispose()}dispose(){this.disposeAll()}};let un=he({name:"FloatingGroup",serviceKey:"floatingGroupService",create:e=>new qr(e)});var jr=class{constructor(e){this._entries=[],this._restorationCleanups=new Set,this._restorationPromise=Promise.resolve(),this._onDidRemove=new m,this.onDidRemove=this._onDidRemove.event,this._host=e}get entries(){return this._entries}get restorationPromise(){return this._restorationPromise}add(e){this._entries.push(e)}remove(e){Ci(this._entries,e)&&!this._host.isDisposed&&this._onDidRemove.fire(e)}findByGroup(e){return this._entries.find(t=>t.popoutGroup===e||t.gridview.element.contains(e.element))}findReferenceGroupId(e){var t;return(t=this._entries.find(i=>i.popoutGroup===e))===null||t===void 0?void 0:t.referenceGroup}observeGridviewSize(e,t,i){var n;let o=(n=e.window)===null||n===void 0?void 0:n.ResizeObserver;if(!o)return;let r=-1,s=-1,a=()=>{let l=e.window;if(this._host.isDisposed||!l||l.closed)return;let h=Math.round(t.element.clientWidth),c=Math.round(t.element.clientHeight);h===r&&c===s||(r=h,s=c,h>0&&c>0&&t.layout(h,c),i.updateAllPositions())},d=new o(()=>{var l;let h=(l=e.window)===null||l===void 0?void 0:l.requestAnimationFrame;h?h.call(e.window,a):a()});return d.observe(t.element),{dispose:()=>d.disconnect()}}scheduleRestoration(e,t,i){return new Promise(n=>{let o=()=>{this._restorationCleanups.delete(o),clearTimeout(r),i?.(),n()},r=setTimeout(()=>{if(this._restorationCleanups.delete(o),this._host.isDisposed){n();return}Promise.resolve(t()).then(()=>n(),()=>n())},e);this._restorationCleanups.add(o)})}finishRestoration(e){this._restorationPromise=Promise.all(e).then(()=>{})}cancelPendingRestorations(){for(let e of[...this._restorationCleanups])e();this._restorationCleanups.clear()}serialize(){return this._entries.map(e=>{let t=e.gridview.serialize(),i=t.root,n=e.popoutGroup.api.location.type==="popout"?e.popoutGroup.api.location.popoutUrl:void 0,o={gridReferenceGroup:e.referenceGroup,position:e.window.dimensions(),url:n};return i.type==="branch"&&i.data.length===1&&i.data[0].type==="leaf"?C(C({},o),{},{data:i.data[0].data}):C(C({},o),{},{grid:t})})}disposeAll(){for(let e of[...this._entries])e.disposable.dispose()}dispose(){this.cancelPendingRestorations(),this.disposeAll(),this._onDidRemove.dispose()}};let Qr=he({name:"PopoutWindow",serviceKey:"popoutWindowService",create:e=>new jr(e)});var es=class{constructor(e){this._watermark=null,this._host=e}update(){if(this._host.hasVisibleGridGroup()){this._unmount();return}if(this._watermark)return;this._watermark=this._host.createWatermarkComponent(),this._watermark.init({containerApi:this._host.api});let e=document.createElement("div");e.className="dv-watermark-container",no(e,"watermark-component"),e.appendChild(this._watermark.element),this._host.mountElement.appendChild(e)}refresh(){this._unmount(),this.update()}_unmount(){var e,t;this._watermark&&(this._watermark.element.parentElement.remove(),(e=(t=this._watermark).dispose)===null||e===void 0||e.call(t),this._watermark=null)}dispose(){this._unmount()}};let ts=he({name:"Watermark",serviceKey:"watermarkService",create:e=>new es(e),init:(e,t)=>(t.update(),new P(q.any(e.onDidAdd,e.onDidRemove)(()=>{t.update()}),e.onDidViewVisibilityChangeMicroTaskQueue(()=>{t.update()})))});var is=class{constructor(){this._edgeGroups=new Map,this._edgeGroupDisposables=new Map,this._autoHide=new WeakMap,this._autoReveal=new WeakMap}add(e,t,i){this._edgeGroups.set(e,t),this._edgeGroupDisposables.set(e,i)}remove(e){var t;(t=this._edgeGroupDisposables.get(e))===null||t===void 0||t.dispose(),this._edgeGroupDisposables.delete(e),this._edgeGroups.delete(e)}get(e){return this._edgeGroups.get(e)}has(e){return this._edgeGroups.has(e)}hasAny(){return this._edgeGroups.size>0}entries(){return this._edgeGroups.entries()}includes(e){for(let t of this._edgeGroups.values())if(t===e)return!0;return!1}findPositionOf(e){for(let[t,i]of this._edgeGroups)if(i===e)return t}setAutoHide(e,t){t===void 0?this._autoHide.delete(e):this._autoHide.set(e,t)}isAutoHide(e){return this._autoHide.get(e)}setAutoReveal(e,t){this._autoReveal.set(e,t)}isAutoReveal(e){var t;return(t=this._autoReveal.get(e))!==null&&t!==void 0?t:!1}disposeAll(){for(let e of this._edgeGroupDisposables.values())e.dispose();this._edgeGroupDisposables.clear(),this._edgeGroups.clear()}dispose(){this.disposeAll()}};let gn=he({name:"EdgeGroup",serviceKey:"edgeGroupService",create:()=>new is}),ns=["left","right","top","bottom"],mn=10,ni=32,os={activationSize:{type:"pixels",value:mn},size:{type:"pixels",value:20}},rs={activationSize:{type:"pixels",value:ni},size:{type:"pixels",value:20}};function bn(e){return typeof e.dndEdges=="object"&&e.dndEdges!==null}function fn(e,t){return!bn(e)&&t&&Qe(e.dockToEdgeGroups)}function _n(e,t){return bn(e)?e.dndEdges:fn(e,t)?rs:os}function ss(e,t){if(!fn(e,t))return;let i=n=>Jt(e.dockToEdgeGroups,n)?ni:mn;return{left:i("left"),right:i("right"),top:i("top"),bottom:i("bottom")}}function as(e){return{resolve:({x:t,y:i,width:n,height:o,zones:r})=>{let s=Ht(r,t,i,n,o,e);return s?{position:s,edge:!1}:null}}}let ds=".dv-tabs-and-actions-container";function ls(e,t){var i,n;let o=e.type.startsWith("drag")?e.target:(i=(n=Fe(t)).elementFromPoint)===null||i===void 0?void 0:i.call(n,e.clientX,e.clientY);return o instanceof Element&&o.closest(ds)!==null}var hs=class{constructor(e){this._widenedEdges=new Set,this._host=e;let t=(o,r)=>{if(this._widenedEdges.has(r)&&ls(o,e.element))return!1;let s=N();return s?s.viewId!==e.id?!1:r==="center"?e.isGridEmpty():!0:r==="center"&&!e.isGridEmpty()?!1:e.dispatchUnhandledDragOver(o,r)},i=_n(e.options,!1),n=()=>{var o;return(o=e.options.dropPositionResolver)!==null&&o!==void 0?o:this._edgeBandResolver};this._html5Target=pe.createDropTarget(e.element,{className:"dv-drop-target-edge",canDisplayOverlay:t,acceptedTargetZones:["top","bottom","left","right","center"],overlayModel:i,getOverrideTarget:()=>e.rootDropTargetOverrideTarget(),getPositionResolver:n}),this._pointerTarget=ie.createDropTarget(e.element,{className:"dv-drop-target-edge",canDisplayOverlay:t,acceptedTargetZones:["top","bottom","left","right","center"],overlayModel:i,getOverrideTarget:()=>e.rootDropTargetOverrideTarget(),getPositionResolver:n}),this.onWillShowOverlay=q.any(this._html5Target.onWillShowOverlay,this._pointerTarget.onWillShowOverlay),this.onDrop=q.any(this._html5Target.onDrop,this._pointerTarget.onDrop),this.setOptions(e.options)}setOptions(e){if("dndEdges"in e){let t=typeof e.dndEdges=="boolean"&&e.dndEdges===!1;this._html5Target.disabled=t,this._pointerTarget.disabled=t}if("dndEdges"in e||"dockToEdgeGroups"in e){let t={dndEdges:"dndEdges"in e?e.dndEdges:this._host.options.dndEdges,dockToEdgeGroups:"dockToEdgeGroups"in e?e.dockToEdgeGroups:this._host.options.dockToEdgeGroups},i=_n(t,this._host.hasEdgeDragReveal);this._html5Target.setOverlayModel(i),this._pointerTarget.setOverlayModel(i);let n=ss(t,this._host.hasEdgeDragReveal);this._edgeBandResolver=n?as(n):void 0,this._widenedEdges=new Set(ns.filter(o=>n?.[o]===ni))}}dispose(){this._html5Target.dispose(),this._pointerTarget.dispose()}};let cs=he({name:"RootDropTarget",serviceKey:"rootDropTargetService",create:e=>new hs(e),init:(e,t)=>(t.setOptions(e.options),O.NONE)}),vs={left:"createLeftHeaderActionComponent",right:"createRightHeaderActionComponent",prefix:"createPrefixHeaderActionComponent"};var ps=class{constructor(e){this._perGroup=new Map,this._host=e}refresh(e){if(!e?.model)return;let t=this._ensureState(e);this._refreshSlot("left",e,t.left),this._refreshSlot("right",e,t.right),this._refreshSlot("prefix",e,t.prefix)}refreshAll(){for(let e of this._host.groups)this.refresh(e)}disposeGroup(e){let t=this._perGroup.get(e);t&&(t.left.dispose(),t.right.dispose(),t.prefix.dispose(),this._perGroup.delete(e))}dispose(){for(let e of[...this._perGroup.keys()])this.disposeGroup(e)}_ensureState(e){let t=this._perGroup.get(e);return t||(t={left:new B,right:new B,prefix:new B},this._perGroup.set(e,t)),t}_refreshSlot(e,t,i){let n=this._host.options[vs[e]];if(n){let o=n(t);i.value=o,o.init({containerApi:this._host.api,api:t.api,group:t}),t.model.attachHeaderAction(e,o.element)}else i.dispose(),t.model.attachHeaderAction(e,void 0)}};let us=he({name:"HeaderActions",serviceKey:"headerActionsService",create:e=>new ps(e),init:(e,t)=>new P(e.onDidRemoveGroup(i=>{t.disposeGroup(i)}))}),wn=e=>e==="load"||e==="clear";function ht(e,t){let i=e.createElement("div");return i.className=t==="assertive"?"dv-live-region-assertive":"dv-live-region",i.setAttribute("role",t==="assertive"?"alert":"status"),i.setAttribute("aria-live",t),i.setAttribute("aria-atomic","true"),Object.assign(i.style,{position:"absolute",width:"1px",height:"1px",margin:"-1px",padding:"0",overflow:"hidden",clip:"rect(0 0 0 0)",clipPath:"inset(50%)",whiteSpace:"nowrap",border:"0"}),i}var gs=class extends P{constructor(e){var t;super(),this._regions=new Map,this._suppressDepth=0,this._locationSubs=new Map,this._host=e;let i=e.element.ownerDocument;this._mainWindow=(t=i.defaultView)!==null&&t!==void 0?t:window;let n={polite:ht(i,"polite"),assertive:ht(i,"assertive")};e.element.appendChild(n.polite),e.element.appendChild(n.assertive),this._regions.set(this._mainWindow,n),this._syncPopoutRegions(),this.addDisposables({dispose:()=>this._disposeRegions()},e.onDidChangePopouts(()=>this._syncPopoutRegions()),e.onDidAddPanel(o=>this._announce(o,"open")),e.onDidRemovePanel(o=>this._announce(o,"close")),e.onWillMutateLayout(o=>{wn(o.kind)&&this._suppressDepth++}),e.onDidMutateLayout(o=>{wn(o.kind)&&(this._suppressDepth=Math.max(0,this._suppressDepth-1))}),e.onDidMaximizedGroupChange(o=>{let r=o.group.activePanel;r&&this._announce(r,o.isMaximized?"maximize":"restore")}),e.onDidAddGroup(o=>this._trackLocation(o)),e.onDidRemoveGroup(o=>{var r;(r=this._locationSubs.get(o.id))===null||r===void 0||r.dispose(),this._locationSubs.delete(o.id)}),{dispose:()=>{this._locationSubs.forEach(o=>o.dispose()),this._locationSubs.clear()}})}_syncPopoutRegions(){let e=this._host.element.ownerDocument,t=new Set([this._mainWindow]);for(let n of this._host.getPopoutWindows()){var i;if(n.document===e||(t.add(n),this._regions.has(n)))continue;let o=n.document,r=(i=o.body)!==null&&i!==void 0?i:o.documentElement,s={polite:ht(o,"polite"),assertive:ht(o,"assertive")};r.appendChild(s.polite),r.appendChild(s.assertive),this._regions.set(n,s)}for(let[n,o]of this._regions)t.has(n)||(o.polite.remove(),o.assertive.remove(),this._regions.delete(n))}_disposeRegions(){for(let e of this._regions.values())e.polite.remove(),e.assertive.remove();this._regions.clear()}_focusedRegions(){for(let[e,t]of this._regions)if(e!==this._mainWindow)try{if(e.document.hasFocus())return t}catch{}return this._regions.get(this._mainWindow)}_trackLocation(e){let t=e.api.location.type,i=e.api.onDidLocationChange(n=>{let o=n.location.type;if(o===t)return;t=o;let r=e.activePanel;if(!r)return;let s;switch(o){case"floating":s="float";break;case"popout":s="popout";break;default:s="dock";break}this._announce(r,s)});this._locationSubs.set(e.id,i)}announce(e,t="polite"){if(this._host.options.announcements===!1||this._suppressDepth>0||!e)return;let i=this._host.options.announcer;if(i){i({message:e,politeness:t});return}let n=this._focusedRegions(),o=t==="assertive"?n.assertive:n.polite;o.textContent="",o.textContent=e}_announce(e,t){var i,n;let o=(i=(n=this._host.options).getAnnouncement)===null||i===void 0?void 0:i.call(n,{kind:t,panel:e});o===null||o===""||this.announce(o??this._defaultMessage(e,t))}_defaultMessage(e,t){var i;let n=$t(this._host.options.messages),o=(i=e.title)!==null&&i!==void 0?i:e.id;switch(t){case"open":return n.panelOpened(o);case"close":return n.panelClosed(o);case"maximize":return n.groupMaximized(o);case"restore":return n.groupRestored(o);case"float":return n.groupFloated(o);case"dock":return n.groupDocked(o);case"popout":return n.groupPoppedOut(o)}}};let Dn=he({name:"LiveRegion",serviceKey:"liveRegionService",create:e=>new gs(e)}),ms=30,bs=-10;var yn=class{constructor(e){this.host=e}dispatchWillDragPanel(e){this.host.fireWillDragPanel(e)}dispatchWillDragGroup(e){this.host.fireWillDragGroup(e)}dispatchWillDrop(e){this.host.fireWillDrop(e)}dispatchWillShowOverlay(e){this.host.fireWillShowOverlay(e)}buildGroupDragGhost(e){let t=this.host.options.createGroupDragGhostComponent;if(!t)return;let i=t(e);return i.init({group:e,api:this.host.api}),{element:i.element,offsetX:ms,offsetY:bs,dispose:i.dispose?()=>{var n;return(n=i.dispose)===null||n===void 0?void 0:n.call(i)}:void 0}}resolveOverlayModel(e,t){var i,n;return(i=(n=this.host.options).dropOverlayModel)===null||i===void 0?void 0:i.call(n,{location:e,group:t})}showPreviewOverlay(e,t){let i=e.model.contentDropTarget;return i.showOverlay(t),O.from(()=>i.clearOverlay())}dispose(){}};let xn=he({name:"AdvancedDnD",serviceKey:"advancedDnDService",create:e=>new yn(e)});var Sn=class{constructor(e){this._host=e}attachToGroup(e){return new P(e.model.onDidCreateTabGroup(t=>{this._host.fireDidCreateTabGroup(t)}),e.model.onDidDestroyTabGroup(t=>{this._host.fireDidDestroyTabGroup(t)}),e.model.onDidAddPanelToTabGroup(t=>{this._host.fireDidAddPanelToTabGroup(t)}),e.model.onDidRemovePanelFromTabGroup(t=>{this._host.fireDidRemovePanelFromTabGroup(t)}),e.model.onDidTabGroupChange(t=>{this._host.fireDidTabGroupChange(t)}),e.model.onDidTabGroupCollapsedChange(t=>{this._host.fireDidTabGroupCollapsedChange(t)}))}dispose(){}};let Cn=he({name:"TabGroupChips",serviceKey:"tabGroupChipsService",create:e=>new Sn(e),init:(e,t)=>{let i=new Map;return new P(e.onDidAddGroup(n=>{i.set(n,t.attachToGroup(n))}),e.onDidRemoveGroup(n=>{var o;(o=i.get(n))===null||o===void 0||o.dispose(),i.delete(n)}),{dispose:()=>{for(let n of i.values())n.dispose();i.clear()}})}});function kn(e,t){var i,n;if(!((i=t.api)===null||i===void 0||(n=i.isPeeking)===null||n===void 0)&&n.call(i))return"calc(var(--dv-overlay-z-index, 999) + 100)";if(!(e instanceof HTMLElement))return;let o=St(e);return o?.style.zIndex?`calc(${o.style.zIndex} * 2)`:void 0}let fs=0,_s=()=>`dv-ctx-menu-item-${fs++}`;function Gn(e){return typeof e=="object"}function oe(e,t,i,n){let o=document.createElement("div");return o.className="dv-context-menu-item",o.setAttribute("role","menuitem"),n&&(o.classList.add("dv-context-menu-item--disabled"),o.setAttribute("aria-disabled","true")),o.textContent=e,n||o.addEventListener("click",()=>{i(),t()}),o}function Pn(){let e=document.createElement("div");return e.className="dv-context-menu-separator",e.setAttribute("role","separator"),e}function ws(){if(globalThis.window===void 0||!globalThis.matchMedia)return!1;let e=globalThis.matchMedia("(pointer: coarse)").matches,t=globalThis.matchMedia("(pointer: fine)").matches;return e&&!t}function Ds(e){let t=document.createElement("div");t.className="dv-context-menu-rename";let i=document.createElement("input");return i.className="dv-context-menu-rename-input",i.type="text",i.placeholder="Name This Group",i.value=e.label,i.addEventListener("input",()=>{e.setLabel(i.value)}),i.addEventListener("keydown",n=>{n.key!=="Escape"&&n.key!=="Enter"&&n.stopPropagation()}),i.addEventListener("click",n=>{n.stopPropagation()}),t.appendChild(i),ws()||requestAnimationFrame(()=>{i.focus(),i.select()}),t}function ys(e,t){let i=document.createElement("div");if(i.className="dv-context-menu-color-picker",!t.enabled)return i;for(let n of t.entries()){let o=document.createElement("div");o.className="dv-context-menu-color-swatch",o.style.setProperty("--dv-tab-group-color",n.value),n.label&&(o.title=n.label),e.color===n.id&&o.classList.add("dv-context-menu-color-swatch--selected"),o.addEventListener("click",()=>{e.setColor(n.id)}),i.appendChild(o)}return i}var zn=class{constructor(e){this.accessor=e}buildMaximizeItem(e,t){let i=e.api.isMaximized();return oe(i?"Restore":"Maximize",t,i?()=>e.api.exitMaximized():()=>e.api.maximize(),!i&&e.api.location.type!=="grid")}buildCollapseItem(e,t){return oe(e.collapsed?"Expand":"Collapse",t,()=>e.toggle())}_shouldInjectPin(){var e;return this._isPinningActive()&&((e=this.accessor.options.pinnedTabs)===null||e===void 0?void 0:e.contextMenuItem)!==!1}_isPinningActive(){var e;return!!this.accessor.pinnedTabsService&&!!(!((e=this.accessor.options.pinnedTabs)===null||e===void 0)&&e.enabled)}_resolveTabItems(e,t,i){var n,o,r;let s=(n=(o=(r=this.accessor.options).getTabContextMenuItems)===null||o===void 0?void 0:o.call(r,{panel:e,group:t,api:this.accessor.api,event:i}))!==null&&n!==void 0?n:[];return this._shouldInjectPin()?["pin",...s]:s}appendComponentItem(e,t,i,n,o,r){var s,a;let d=(s=(a=this.accessor.options).createContextMenuItemComponent)===null||s===void 0?void 0:s.call(a,{id:_s(),component:t.component});d&&(r.addDisposables(d),d.init(C(C({},i),{},{group:n,api:this.accessor.api,close:o,componentProps:t.componentProps})),e.appendChild(d.element))}buildBuiltInTabItem(e,t,i,n){switch(e){case"separator":return Pn();case"close":return oe("Close",n,()=>t.api.close());case"closeOthers":return oe("Close Others",n,()=>{i.panels.filter(o=>o!==t).forEach(o=>o.api.close())});case"closeAll":return oe("Close All",n,()=>{[...i.panels].forEach(o=>o.api.close())});case"closeLeft":{let o=i.panels.indexOf(t);return oe("Close to the Left",n,()=>{i.panels.filter((r,s)=>s<o).forEach(r=>r.api.close())},o<=0)}case"closeRight":{let o=i.panels.indexOf(t);return oe("Close to the Right",n,()=>{i.panels.filter((r,s)=>s>o).forEach(r=>r.api.close())},o===-1||o>=i.panels.length-1)}case"maximize":return this.buildMaximizeItem(t,n);case"float":return oe("Float",n,()=>this.accessor.api.addFloatingGroup(t),t.api.location.type==="floating");case"popout":return oe("Open in New Window",n,()=>{this.accessor.api.addPopoutGroup(t)},t.api.location.type==="popout");case"pin":return this._isPinningActive()?oe(t.api.isPinned?"Unpin tab":"Pin tab",n,()=>t.api.setPinned(!t.api.isPinned)):void 0;default:return}}appendConfigItem(e,t,i,n,o,r){t.element?e.appendChild(t.element):t.component?this.appendComponentItem(e,t,i,n,o,r):t.label&&e.appendChild(oe(t.label,o,()=>{var s;return(s=t.action)===null||s===void 0?void 0:s.call(t)},t.disabled))}show(e,t,i){let n=this._resolveTabItems(e,t,i);if(n.length===0)return;i.preventDefault();let o=this.accessor.getPopupServiceForGroup(t),r=()=>o.close(),s=new P,a=document.createElement("div");a.className="dv-context-menu",a.setAttribute("role","menu");try{for(let d of n){if(Gn(d)){this.appendConfigItem(a,d,{panel:e},t,r,s);continue}let l=this.buildBuiltInTabItem(d,e,t,r);l&&a.appendChild(l)}}catch(d){throw s.dispose(),d}o.openPopover(a,{x:i.clientX,y:i.clientY,zIndex:kn(i.target,t)},{onClose:()=>s.dispose()})}showForChip(e,t,i){if(!this.accessor.options.getTabGroupChipContextMenuItems)return;let n=this.accessor.options.getTabGroupChipContextMenuItems({tabGroup:e,group:t,api:this.accessor.api,event:i});if(n.length===0)return;i.preventDefault();let o=this.accessor.getPopupServiceForGroup(t),r=()=>o.close(),s=new P,a=document.createElement("div");a.className="dv-context-menu",a.setAttribute("role","menu");try{for(let d of n)d==="separator"?a.appendChild(Pn()):d==="rename"?a.appendChild(Ds(e)):d==="colorPicker"?a.appendChild(ys(e,this.accessor.tabGroupColorPalette)):d==="collapse"?a.appendChild(this.buildCollapseItem(e,r)):d==="close"?a.appendChild(oe("Close All",r,()=>{t.panels.filter(l=>e.containsPanel(l.id)).forEach(l=>l.api.close())})):Gn(d)&&this.appendConfigItem(a,d,{tabGroup:e},t,r,s)}catch(d){throw s.dispose(),d}o.openPopover(a,{x:i.clientX,y:i.clientY,zIndex:kn(i.target,t)},{onClose:()=>s.dispose()})}};let Tn=he({name:"ContextMenu",serviceKey:"contextMenuService",create:e=>new zn(e)}),xs=[un,Qr,ts,gn,cs,us,Dn,xn,Cn,Tn];var Ss=class{constructor(){this.cache=new WeakMap,this.currentFrameId=0,this.rafId=null}getPosition(e){let t=this.cache.get(e);if(t?.frameId===this.currentFrameId)return t.rect;this.scheduleFrameUpdate();let i=yt(e);return this.cache.set(e,{rect:i,frameId:this.currentFrameId}),i}invalidate(){this.currentFrameId++}scheduleFrameUpdate(){this.rafId||(this.rafId=requestAnimationFrame(()=>{this.currentFrameId++,this.rafId=null}))}};let An=-1;function oi(e){let t=e.group.api;return t.location.type==="edge"&&t.isCollapsed()}function Cs(){let e=document.createElement("div");return e.tabIndex=-1,e}function Ie(e,t,i){let n=`${i}px`;e[t]!==n&&(e[t]=n)}let we=new WeakMap;var En=class extends P{constructor(e,t){super(),this.element=e,this.accessor=t,this.map={},this._disposed=!1,this._generation=0,this.positionCache=new Ss,this.addDisposables(O.from(()=>{for(let i of Object.values(this.map))we.get(i.panel)===this&&we.delete(i.panel),i.disposable.dispose(),i.destroy.dispose(),this.cancelPendingUpdate(i);this._disposed=!0}))}updateAllPositions(){if(!this._disposed){this.positionCache.invalidate();for(let e of Object.values(this.map))e.panel.api.isVisible&&e.resize&&e.resize()}}repositionPanelOverlay(e,t=!1,i){var n;if(this._disposed)return;let o=this.map[e];o&&(o.forceVisible=t,o.clip=i,this.positionCache.invalidate(),(n=o.resize)===null||n===void 0||n.call(o))}cancelPendingUpdate(e){e.pendingUpdate!==void 0&&(cancelAnimationFrame(e.pendingUpdate),e.pendingUpdate=void 0)}detatch(e){if(this.map[e.api.id]){let t=this.map[e.api.id];return t.disposable.dispose(),t.destroy.dispose(),this.cancelPendingUpdate(t),delete this.map[e.api.id],we.get(t.panel)===this&&we.delete(t.panel),!0}return!1}attach(e){var t,i,n;let{panel:o,referenceContainer:r}=e,s=we.get(o);if(s&&s!==this&&s.detatch(o),this._disposed?we.delete(o):we.set(o,this),!this.map[o.api.id]){let _=Cs();_.className="dv-render-overlay",_.style.visibility="hidden",this.map[o.api.id]={panel:o,disposable:O.NONE,destroy:O.NONE,element:_,retainPreviousGeometry:!1,positioned:!1,generation:++this._generation}}let a=this.map[o.api.id];if(a.referenceContainer!==r){a.generation=++this._generation,this.cancelPendingUpdate(a),a.referenceContainer=r;let _=oi(o);a.retainPreviousGeometry=a.positioned&&!_,_&&!a.forceVisible&&(a.element.style.visibility="hidden",a.element.style.pointerEvents="none")}let d=a.generation,l=a.element,h=o.view.content.element,c=_=>{if(!_||_.width<=0||_.height<=0)return;let w=this.map[o.api.id];!w||w.forceVisible||w.positioned&&o.api.isVisible||(Ie(l.style,"width",_.width),Ie(l.style,"height",_.height))};c(r.dimensions),h.parentElement!==l&&l.appendChild(h),l.parentElement!==this.element&&this.element.appendChild(l);let v=()=>{let _=o.api.id,w=this.map[_];if(w?.generation!==d||w.pendingUpdate!==void 0)return;w.pendingUpdate=An;let f=requestAnimationFrame(()=>{var G;let k=this.map[_];if(k&&(k.pendingUpdate=void 0),this.isDisposed||k?.generation!==d)return;let I=(G=k.forceVisible)!==null&&G!==void 0?G:!1,S=k.clip,y=oi(o),E=!I&&(!o.api.isVisible||y),T=this.positionCache.getPosition(r.element),A=this.positionCache.getPosition(this.element),V=T.left-A.left,M=T.top-A.top,H=T.width,W=T.height;if(H===0||W===0){if(y&&!I){k.retainPreviousGeometry=!1,l.style.visibility="hidden",l.style.pointerEvents="none",l.style.clipPath="",l.style.zIndex="";return}if(k.retainPreviousGeometry){E&&(l.style.visibility="hidden",l.style.pointerEvents="none");return}}if(k.retainPreviousGeometry=!1,k.positioned=!0,Ie(l.style,"left",V),Ie(l.style,"top",M),Ie(l.style,"width",H),Ie(l.style,"height",W),E?(l.style.visibility="hidden",l.style.pointerEvents="none"):(l.style.visibility="",l.style.pointerEvents=""),I?l.style.zIndex="1000":o.api.location.type!=="floating"&&(l.style.zIndex=""),S){var L,$;let U=this.element.ownerDocument.defaultView,te=(L=U?.scrollX)!==null&&L!==void 0?L:0,ge=($=U?.scrollY)!==null&&$!==void 0?$:0,Oe=S.top+ge,pt=S.left+te,ut=Math.max(0,Oe-T.top),gt=Math.max(0,pt-T.left),mt=Math.max(0,T.left+H-(S.right+te)),li=Math.max(0,T.top+W-(S.bottom+ge));l.style.clipPath=`inset(${ut}px ${mt}px ${li}px ${gt}px)`}else l.style.clipPath="";x(l,"dv-render-overlay-float",o.group.api.location.type==="floating")});w.pendingUpdate===An&&(w.pendingUpdate=f)},p=()=>{var _;let w=!(!((_=this.map[o.api.id])===null||_===void 0)&&_.forceVisible)&&oi(o);if(o.api.isVisible&&!w){var f;this.positionCache.invalidate(),v(),!((f=this.map[o.api.id])===null||f===void 0)&&f.retainPreviousGeometry&&(l.style.visibility=""),l.style.pointerEvents=""}else l.style.visibility="hidden",l.style.pointerEvents="none"},g=new B,u=()=>{o.api.location.type==="floating"?queueMicrotask(()=>{if(b.isDisposed)return;let _=this.accessor.getFloatingWindowForGroup(o.api.group);if(!_)return;let w=_.overlay.element,f=()=>{let k=Number(w.getAttribute("aria-level"));l.style.zIndex=`calc(var(--dv-overlay-z-index, 999) + ${k*2+1})`},G=new MutationObserver(()=>{f()});g.value=O.from(()=>G.disconnect()),G.observe(w,{attributeFilter:["aria-level"],attributes:!0}),f()}):l.style.zIndex=""},b=new P(g,new Ei(l,{onDragEnd:_=>{r.dropTarget.dnd.onDragEnd(_)},onDragEnter:_=>{r.dropTarget.dnd.onDragEnter(_)},onDragLeave:_=>{r.dropTarget.dnd.onDragLeave(_)},onDrop:_=>{r.dropTarget.dnd.onDrop(_)},onDragOver:_=>{r.dropTarget.dnd.onDragOver(_)}}),o.api.onDidVisibilityChange(()=>{p()}),o.api.onDidDimensionsChange(()=>{o.api.isVisible&&v()}),(t=(i=(n=o.group.api).onDidCollapsedChange)===null||i===void 0?void 0:i.call(n,()=>{this.positionCache.invalidate(),v()}))!==null&&t!==void 0?t:O.NONE,r.onDidDimensionsChange(_=>{c(_)}),o.api.onDidLocationChange(()=>{u()}));return this.map[o.api.id].destroy=O.from(()=>{h.parentElement===l&&h.remove(),l.remove()}),u(),queueMicrotask(()=>{this.isDisposed||p()}),this.map[o.api.id].disposable.dispose(),this.map[o.api.id].disposable=b,this.map[o.api.id].resize=v,l}},ks=class extends P{constructor(e){super(),this.accessor=e,this.init()}init(){let e=new Set,t=new Set;this.addDisposables(this.accessor.onDidAddPanel(i=>{if(e.has(i.api.id))throw new Error(`dockview: Invalid event sequence. [onDidAddPanel] called for panel ${i.api.id} but panel already exists`);e.add(i.api.id)}),this.accessor.onDidRemovePanel(i=>{if(e.has(i.api.id))e.delete(i.api.id);else throw new Error(`dockview: Invalid event sequence. [onDidRemovePanel] called for panel ${i.api.id} but panel does not exists`)}),this.accessor.onDidAddGroup(i=>{if(t.has(i.api.id))throw new Error(`dockview: Invalid event sequence. [onDidAddGroup] called for group ${i.api.id} but group already exists`);t.add(i.api.id)}),this.accessor.onDidRemoveGroup(i=>{if(t.has(i.api.id))t.delete(i.api.id);else throw new Error(`dockview: Invalid event sequence. [onDidRemoveGroup] called for group ${i.api.id} but group does not exists`)}))}};function Gs(e){if(!e.matchMedia)return!1;let t=e.matchMedia("(pointer: coarse)").matches,i=e.matchMedia("(pointer: fine)").matches;return t&&!i}function In(e){var t,i,n,o,r,s,a;let d=(t=e.window)!==null&&t!==void 0?t:window,l=(i=e.capture)!==null&&i!==void 0?i:!1,h=(n=e.escape)!==null&&n!==void 0?n:!0,c=(o=e.keys)!==null&&o!==void 0?o:[],v=(r=e.outsidePointerDown)!==null&&r!==void 0?r:!0,p=(s=e.pointerDownGraceMs)!==null&&s!==void 0?s:0,g=(a=e.now)!==null&&a!==void 0?a:Date.now,u=g(),b=new P,_=w=>{var f,G;return e.isInside?e.isInside(w):Dt(w,(f=(G=e.elements)===null||G===void 0?void 0:G.call(e))!==null&&f!==void 0?f:[])};if((h||c.length>0)&&b.addDisposables(z(d,"keydown",w=>{(h&&w.key==="Escape"||c.includes(w.key))&&e.onDismiss()},l)),(v||e.onInsidePointerDown)&&b.addDisposables(z(d,"pointerdown",w=>{if(_(w)){var f;(f=e.onInsidePointerDown)===null||f===void 0||f.call(e,w);return}!v||g()-u<p||e.onDismiss()},l)),e.resize&&b.addDisposables(z(d,"resize",()=>{Gs(d)||e.onDismiss()})),e.focusOut){let w=()=>{var S,y,E;return(S=(y=e.anchor)===null||y===void 0?void 0:y.call(e))!==null&&S!==void 0?S:(E=e.elements)===null||E===void 0?void 0:E.call(e)[0]},f=new WeakSet,G=S=>{var y,E;if(f.has(S))return;f.add(S);let T=S.target;T instanceof Element&&((e.isFocusInside?e.isFocusInside(to(T,w())):Dt(S,(y=(E=e.elements)===null||E===void 0?void 0:E.call(e))!==null&&y!==void 0?y:[]))||e.onDismiss())},k=new Map,I=()=>{var S,y,E;let T=new Set,A=(S=e.anchor)===null||S===void 0?void 0:S.call(e),V=[...(y=(E=e.elements)===null||E===void 0?void 0:E.call(e))!==null&&y!==void 0?y:[],...A?[A]:[]];for(let M of V)for(let H of eo(M))T.add(H);for(let[M,H]of k)T.has(M)||(H.dispose(),k.delete(M));for(let M of T)k.has(M)||k.set(M,z(M,"focusin",G,l))};b.addDisposables(z(d,"focusin",S=>{I(),G(S)},l),{dispose:()=>{for(let[,S]of k)S.dispose();k.clear()}}),I()}return b}var On=class extends P{constructor(e,t=globalThis.window){super(),this._active=null,this._activeDisposable=new B,this._root=e,this._window=t,this._element=t.document.createElement("div"),this._element.className="dv-popover-anchor",this._element.style.position="relative",this._root.prepend(this._element),this.addDisposables(O.from(()=>{this.close()}),this._activeDisposable)}updateRoot(e){e.prepend(this._element),this._root=e}openPopover(e,t,i){var n;this.close();let o=this._window.document.createElement("div");o.style.position="absolute",o.style.zIndex=(n=t.zIndex)!==null&&n!==void 0?n:"var(--dv-overlay-z-index)",o.appendChild(e);let r=this._element.getBoundingClientRect(),s=r.left,a=r.top;o.style.top=`${t.y-a}px`,o.style.left=`${t.x-s}px`,this._element.appendChild(o),this._active=o;let d=200;this._activeDisposable.value=new P(In({window:this._window,onDismiss:()=>this.close(),elements:()=>this._active?[this._active]:[],keys:["Enter"],pointerDownGraceMs:d,resize:!0}),i?.onClose?O.from(i.onClose):O.NONE),this._window.requestAnimationFrame(()=>{lo(o,this._root)})}close(){this._active&&(this._active.remove(),this._activeDisposable.dispose(),this._active=null)}},ri=class extends P{get renderedOutline(){return this._model?this._outline:void 0}get disabled(){return this._disabled}set disabled(e){this.disabled!==e&&(this._disabled=e,e&&this._clearNow())}_cancelPendingClear(){this._pendingClear!==void 0&&(clearTimeout(this._pendingClear),this._pendingClear=void 0)}_clearNow(){this._cancelPendingClear(),this._model&&this._model.root.remove(),this._model=void 0}get model(){if(!this.disabled)return{clear:()=>{this._clearNow()},scheduleClear:()=>{this._pendingClear!==void 0||!this._model||(this._pendingClear=setTimeout(()=>{this._pendingClear=void 0,this._clearNow()},0))},exists:()=>!!this._model,getElements:(e,t)=>{this._cancelPendingClear();let i=this._outline!==t;if(this._outline=t,this._model)return this._model.changed=i,this._model;let n=this.createContainer(),o=this.createAnchor();if(this._model={root:n,overlay:o,changed:i},n.appendChild(o),this.element.appendChild(n),e?.target instanceof HTMLElement){let r=e.target.getBoundingClientRect(),s=this.element.getBoundingClientRect();o.style.left=`${r.left-s.left}px`,o.style.top=`${r.top-s.top}px`}return this._model}}}constructor(e,t){super(),this.element=e,this._disabled=!1,this._disabled=t.disabled,this.addDisposables(O.from(()=>{var i;(i=this.model)===null||i===void 0||i.clear()}))}createContainer(){let e=document.createElement("div");return e.className="dv-drop-target-container",e}createAnchor(){let e=document.createElement("div");return e.className="dv-drop-target-anchor",e.style.visibility="hidden",e}};let si=["left","right","top","bottom"];function ct(e){return e==="left"||e==="right"}let Ps={marginShare:0,size:Number.POSITIVE_INFINITY};var zs=class{get _effectiveBaseCollapsed(){var e;return(e=this._measuredTabSize)!==null&&e!==void 0?e:this._baseCollapsedSize}get minimumSize(){return this._isCollapsed?this.collapsedSize:this._baseMinimumSize!==void 0?this._baseMinimumSize+this._axis.marginShare:this._effectiveBaseCollapsed+50+this._axis.marginShare}get maximumSize(){return this._isCollapsed?this.collapsedSize:this._expandedMaximumSize}get element(){return this._group.element}get isCollapsed(){return this._isCollapsed}get lastExpandedSize(){return this._lastExpandedSize}get lastExpandedContentSize(){return this._lastExpandedSize-this._axis.marginShare}get collapsedSize(){return this._effectiveBaseCollapsed+this._axis.marginShare}get configuredMinimumSize(){return this._baseMinimumSize}get configuredMaximumSize(){return this._expandedMaximumSize}get configuredCollapsedSize(){return this._baseCollapsedSize}constructor(e,t,i,n=Ps){var o,r,s;this._onDidChange=new m,this.onDidChange=this._onDidChange.event,this.snap=!1,this.priority="low",this._isCollapsed=!1,this._isVisible=!0,this._tabSizeDisposables=new P,this._group=t,this._orientation=i,t.element.classList.add("dv-edge-group"),t.element.dataset.testid=`dv-edge-group-${e.id}`,this._baseCollapsedSize=(o=e.collapsedSize)!==null&&o!==void 0?o:35,this._baseMinimumSize=e.minimumSize,this._axis=n,this._expandedMaximumSize=(r=e.maximumSize)!==null&&r!==void 0?r:Number.POSITIVE_INFINITY,this._lastExpandedSize=(s=e.initialSize)!==null&&s!==void 0?s:200,e.collapsed&&(this._isCollapsed=!0,t.element.classList.add("dv-edge-collapsed")),this._observeTabStrip()}_observeTabStrip(){let e=this._group.element.querySelector(".dv-tabs-and-actions-container");e&&this._tabSizeDisposables.addDisposables(_e(e,()=>{let{headerPosition:t}=this._group;(t==="left"||t==="right")==(this._orientation==="horizontal")&&this._applyMeasuredTabSize(this._orientation==="vertical"?e.offsetHeight:e.offsetWidth)}))}_applyMeasuredTabSize(e){e<=0||e===this._measuredTabSize||(this._measuredTabSize=e,this._isCollapsed&&this._onDidChange.fire({size:this.collapsedSize}))}layout(e,t){!this._isCollapsed&&this._isVisible&&this._axis.size>0&&(this._lastExpandedSize=e+this._axis.marginShare),this._orientation==="horizontal"?this._group.layout(e,t):this._group.layout(t,e)}setCollapsed(e){this._isCollapsed!==e&&(this._isCollapsed=e,this._group.element.classList.toggle("dv-edge-collapsed",e))}setVisible(e){this._isVisible=e}restoreExpandedSize(e){this._lastExpandedSize=e}updateSizing(e,t){this._baseCollapsedSize=e,this._baseMinimumSize=t}dispose(){this._tabSizeDisposables.dispose(),this._onDidChange.dispose()}},Ts=class{get element(){return this._dockviewElement}constructor(e,t){this._dockviewElement=e,this._layoutDockview=t,this.priority="high",this.minimumSize=100,this.maximumSize=Number.POSITIVE_INFINITY,this._onDidChange=new m,this.onDidChange=this._onDidChange.event}layout(e,t){this._layoutDockview(t,e)}setVisible(e){}dispose(){this._onDidChange.dispose()}},As=class{get element(){return this._element}constructor(e,t=0){this._onDidChange=new m,this.onDidChange=this._onDidChange.event,this.minimumSize=100,this.maximumSize=Number.POSITIVE_INFINITY,this.priority="high",this._element=document.createElement("div"),this._element.className="dv-shell-middle-column",this._element.style.height="100%",this._element.style.width="100%",this._splitview=new me(this._element,{orientation:"VERTICAL",proportionalLayout:!1,margin:t}),this._centerIndex=0,this._splitview.addView(e,{type:"distribute"},0)}addTopView(e,t){this._splitview.addView(e,t,0),this._topIndex=0,this._centerIndex+=1,this._bottomIndex!==void 0&&(this._bottomIndex+=1)}addBottomView(e,t){let i=this._splitview.length;this._splitview.addView(e,t,i),this._bottomIndex=i}removeView(e){let t=e==="top"?this._topIndex:this._bottomIndex;t!==void 0&&(this._splitview.removeView(t),e==="top"?(this._topIndex=void 0,this._centerIndex-=1,this._bottomIndex!==void 0&&(this._bottomIndex-=1)):this._bottomIndex=void 0)}layout(e,t){this._splitview.layout(t,e)}setVisible(e){}setViewVisible(e,t){let i=e==="top"?this._topIndex:this._bottomIndex;i!==void 0&&this._splitview.setViewVisible(i,t)}isViewVisible(e){let t=e==="top"?this._topIndex:this._bottomIndex;return t!==void 0?this._splitview.isViewVisible(t):!1}getViewSize(e){let t=e==="top"?this._topIndex:this._bottomIndex;return t!==void 0?this._splitview.getViewSize(t):0}getViewCachedVisibleSize(e){let t=e==="top"?this._topIndex:this._bottomIndex;if(t!==void 0)return this._splitview.getViewCachedVisibleSize(t)}resizeView(e,t){let i=e==="top"?this._topIndex:this._bottomIndex;i!==void 0&&this._splitview.resizeView(i,t)}get axis(){return this._splitview}updateMargin(e){this._splitview.margin=e}get disabled(){return this._splitview.disabled}set disabled(e){this._splitview.disabled=e}dispose(){this._onDidChange.dispose(),this._splitview.dispose()}},Es=class{constructor(e,t,i,n=0,o=35){this._disposables=new P,this._viewConfigs=new Map,this._pendingSizes=new Map,this._currentWidth=0,this._currentHeight=0,this._gap=n,this._defaultCollapsedSize=o,this._shellElement=document.createElement("div"),this._shellElement.className="dv-shell",this._shellElement.style.height="100%",this._shellElement.style.width="100%",this._shellElement.style.position="relative",e.appendChild(this._shellElement);let r=new Ts(t,i);this._middleColumn=new As(r,n),this._outerSplitview=new me(this._shellElement,{orientation:"HORIZONTAL",proportionalLayout:!1,margin:n}),this._middleIndex=0,this._outerSplitview.addView(this._middleColumn,{type:"distribute"},0),this._disposables.addDisposables(_e(this._shellElement,s=>{if(!this._shellElement.offsetParent||!He(this._shellElement))return;let a=Math.round(s.contentRect.width),d=Math.round(s.contentRect.height);a===this._currentWidth&&d===this._currentHeight||this.layout(a,d)}),this._outerSplitview,this._middleColumn,r)}get element(){return this._shellElement}get locked(){return this._outerSplitview.disabled}set locked(e){this._outerSplitview.disabled=e,this._middleColumn.disabled=e}addEdgeView(e,t,i){var n;if(this.hasEdgeGroup(e))throw new Error(`dockview: edge group already registered at position '${e}'`);this._viewConfigs.set(e,t);let o=new zs(C(C({},t),{},{collapsedSize:(n=t.collapsedSize)!==null&&n!==void 0?n:this._defaultCollapsedSize}),i,ct(e)?"horizontal":"vertical",this._axisFor(e)),r=o.isCollapsed?o.collapsedSize:o.lastExpandedSize;switch(e){case"left":this._outerSplitview.addView(o,r,0),this._leftIndex=0,this._middleIndex+=1,this._rightIndex!==void 0&&(this._rightIndex+=1),this._leftView=o;break;case"right":{let s=this._outerSplitview.length;this._outerSplitview.addView(o,r,s),this._rightIndex=s,this._rightView=o}break;case"top":this._middleColumn.addTopView(o,r),this._topView=o;break;case"bottom":this._middleColumn.addBottomView(o,r),this._bottomView=o;break}return this._disposables.addDisposables(o),!o.isCollapsed&&!this._canResize(e)&&this._pendingSizes.set(e,r),this._relayout(),o}layoutFromElement(){if(!this._shellElement.offsetParent||!He(this._shellElement))return;let e=Math.round(this._shellElement.clientWidth),t=Math.round(this._shellElement.clientHeight);e===0||t===0||this.layout(e,t)}layout(e,t){this._currentWidth=e,this._currentHeight=t,this._outerSplitview.layout(e,t),this._flushPendingSizes()}updateTheme(e,t){this._gap=e,this._defaultCollapsedSize=t,this._outerSplitview.margin=e,this._middleColumn.updateMargin(e),this._applyThemeSizing(),this._relayout()}_hasSiblingOn(e){return ct(e)?this._leftView!==void 0&&this._rightView!==void 0:this._topView!==void 0&&this._bottomView!==void 0}_axisFor(e){return ct(e)?this._outerSplitview:this._middleColumn.axis}_applyThemeSizing(){for(let t of si){let i=this._getView(t),n=this._viewConfigs.get(t);if(i&&n){var e;i.updateSizing((e=n.collapsedSize)!==null&&e!==void 0?e:this._defaultCollapsedSize,n.minimumSize)}}}_relayout(){this._currentWidth>0&&this._currentHeight>0&&this.layout(this._currentWidth,this._currentHeight)}_slotSize(e){switch(e){case"left":return this._leftIndex===void 0?0:this._outerSplitview.getViewSize(this._leftIndex);case"right":return this._rightIndex===void 0?0:this._outerSplitview.getViewSize(this._rightIndex);case"top":case"bottom":return this._middleColumn.getViewSize(e)}}removeEdgeView(e){let t=this._getView(e);if(t){switch(e){case"left":this._outerSplitview.removeView(this._leftIndex),this._leftIndex=void 0,this._leftView=void 0,this._middleIndex-=1,this._rightIndex!==void 0&&(this._rightIndex-=1);break;case"right":this._outerSplitview.removeView(this._rightIndex),this._rightIndex=void 0,this._rightView=void 0;break;case"top":this._middleColumn.removeView("top"),this._topView=void 0;break;case"bottom":this._middleColumn.removeView("bottom"),this._bottomView=void 0;break}this._disposables.removeDisposable(t),t.dispose(),this._viewConfigs.delete(e),this._pendingSizes.delete(e),this._relayout()}}hasEdgeGroup(e){switch(e){case"top":return this._topView!==void 0;case"bottom":return this._bottomView!==void 0;case"left":return this._leftView!==void 0;case"right":return this._rightView!==void 0}}setEdgeGroupVisible(e,t){let i=this._getView(e)!==void 0&&t!==this.isEdgeGroupVisible(e);switch(e){case"left":this._leftIndex!==void 0&&this._outerSplitview.setViewVisible(this._leftIndex,t);break;case"right":this._rightIndex!==void 0&&this._outerSplitview.setViewVisible(this._rightIndex,t);break;case"top":case"bottom":this._middleColumn.setViewVisible(e,t);break}i&&this._gap>0&&this._hasSiblingOn(e)&&this._relayout(),t&&this._flushPendingSizes()}isEdgeGroupVisible(e){switch(e){case"left":return this._leftIndex!==void 0?this._outerSplitview.isViewVisible(this._leftIndex):!1;case"right":return this._rightIndex!==void 0?this._outerSplitview.isViewVisible(this._rightIndex):!1;case"top":case"bottom":return this._middleColumn.isViewVisible(e)}}setEdgeGroupCollapsed(e,t){let i=this._getView(e);i&&(i.setCollapsed(t),t?(this._pendingSizes.delete(e),this._resizeView(e,i.collapsedSize)):this.resizeEdgeGroup(e,i.lastExpandedSize))}resizeEdgeGroup(e,t){let i=this._getView(e);if(!i||!Number.isFinite(t))return;let n=Math.round(t);if(!(n<=0)){if(i.restoreExpandedSize(n),i.isCollapsed){this._pendingSizes.delete(e);return}this._canResize(e)?(this._pendingSizes.delete(e),this._resizeView(e,n)):this._pendingSizes.set(e,n)}}_canResize(e){return this.isEdgeGroupVisible(e)&&this._axisFor(e).size>0}_resizeView(e,t){switch(e){case"left":this._leftIndex!==void 0&&this._outerSplitview.resizeView(this._leftIndex,t);break;case"right":this._rightIndex!==void 0&&this._outerSplitview.resizeView(this._rightIndex,t);break;case"top":case"bottom":this._middleColumn.resizeView(e,t);break}}_flushPendingSizes(){if(this._pendingSizes.size!==0)for(let[e,t]of this._pendingSizes){let i=this._getView(e);!i||i.isCollapsed||!this._canResize(e)||(this._pendingSizes.delete(e),this._resizeView(e,t))}}isEdgeGroupCollapsed(e){var t,i;return(t=(i=this._getView(e))===null||i===void 0?void 0:i.isCollapsed)!==null&&t!==void 0?t:!1}getEdgeGroupExpandedSize(e){var t,i;return(t=(i=this._getView(e))===null||i===void 0?void 0:i.lastExpandedContentSize)!==null&&t!==void 0?t:0}_getView(e){switch(e){case"top":return this._topView;case"bottom":return this._bottomView;case"left":return this._leftView;case"right":return this._rightView}}toJSON(){let e={};for(let t of si){let i=this._getView(t);if(!i)continue;let n=this.isEdgeGroupVisible(t);e[t]={size:this._expandedSize(i,t,n),visible:n,collapsed:i.isCollapsed||void 0,minimumSize:i.configuredMinimumSize,maximumSize:Number.isFinite(i.configuredMaximumSize)?i.configuredMaximumSize:void 0,collapsedSize:i.configuredCollapsedSize}}return e}_expandedSize(e,t,i){if(e.isCollapsed)return e.lastExpandedSize;let n=this._pendingSizes.get(t);if(n!==void 0)return n;if(!i){var o;return(o=this._cachedVisibleSize(t))!==null&&o!==void 0?o:e.lastExpandedSize}return this._slotSize(t)}_cachedVisibleSize(e){switch(e){case"left":return this._leftIndex===void 0?void 0:this._outerSplitview.getViewCachedVisibleSize(this._leftIndex);case"right":return this._rightIndex===void 0?void 0:this._outerSplitview.getViewCachedVisibleSize(this._rightIndex);case"top":case"bottom":return this._middleColumn.getViewCachedVisibleSize(e)}}fromJSON(e){for(let i of si){var t;let n=e[i],o=this._getView(i);!n||!o||(o.restoreExpandedSize(n.size),o.setCollapsed((t=n.collapsed)!==null&&t!==void 0?t:!1),n.collapsed?(this._pendingSizes.delete(i),this._resizeView(i,o.collapsedSize)):this.resizeEdgeGroup(i,n.size),this.setEdgeGroupVisible(i,!!n.visible))}}dispose(){this._disposables.dispose(),this._shellElement.remove()}};function Mn(e){e.error?console.error("dockview: failed to create popout.",e.error):e.reason==="blocked"?console.error("dockview: failed to create popout. perhaps you need to allow pop-ups for this website"):console.error(`dockview: failed to create popout (${e.reason}).`)}function Is(e){var t;return new Kt((t=e.tabGroupColors)!==null&&t!==void 0?t:nt,e.tabGroupAccent!=="off")}function vt(e){let t=e.from.activePanel;[...e.from.panels].map(i=>{let n=e.from.model.removePanel(i);return e.from.model.renderContainer.detatch(i),n}).forEach(i=>{e.to.model.openPanel(i,{skipSetActive:t!==i,skipSetGroupActive:!0})})}let ai=()=>({dispose:()=>{}}),Os=ai,Ln=100;var Rn=class extends Rt{fireDidCreateTabGroup(e){this._onDidCreateTabGroup.fire(e)}fireDidDestroyTabGroup(e){this._onDidDestroyTabGroup.fire(e)}fireDidAddPanelToTabGroup(e){this._onDidAddPanelToTabGroup.fire(e)}fireDidRemovePanelFromTabGroup(e){this._onDidRemovePanelFromTabGroup.fire(e)}fireDidTabGroupChange(e){this._onDidTabGroupChange.fire(e)}fireDidTabGroupCollapsedChange(e){this._onDidTabGroupCollapsedChange.fire(e)}get orientation(){return this.gridview.orientation}get totalPanels(){return this.panels.length}get panels(){return this.groups.flatMap(e=>e.panels)}get dndCapabilities(){return ne(this.options)}get options(){return this._options}get tabGroupColorPalette(){return this._tabGroupColorPalette}get activePanel(){let e=this.activeGroup;if(e)return e.activePanel}get renderer(){var e;return(e=this.options.defaultRenderer)!==null&&e!==void 0?e:"onlyWhenVisible"}get defaultHeaderPosition(){var e;return(e=this.options.defaultHeaderPosition)!==null&&e!==void 0?e:"top"}get api(){return this._api}get floatingGroups(){var e,t;return(e=(t=this._moduleRegistry)===null||t===void 0||(t=t.services.floatingGroupService)===null||t===void 0?void 0:t.floatingGroups)!==null&&e!==void 0?e:[]}getFloatingWindowForGroup(e){var t;return(t=this._floatingGroupService)===null||t===void 0?void 0:t.findByGroup(e)}_gatherFloatingGroupBoxes(e){return this.getFloatingGroupSnapshots(e).map(t=>t.box)}getFloatingContainer(){var e;return(e=this._floatingOverlayHost)!==null&&e!==void 0?e:this.gridview.element}getFloatingGroupSnapshots(e){let t=this.getFloatingContainer().getBoundingClientRect();return this.floatingGroups.filter(i=>i.group!==e).map(i=>{let n=i.overlay.element.getBoundingClientRect();return{group:i.group,box:{left:n.left-t.left,top:n.top-t.top,width:n.width,height:n.height}}})}mergeFloatInto(e,t,i){e===t||!this.getPanel(t.id)||this.moveGroupOrPanel({from:{groupId:e.id},to:{group:t,position:i}})}getGridSplitterRects(){let e=this.getFloatingContainer().getBoundingClientRect(),t=[];return this.gridview.element.querySelectorAll(".dv-sash").forEach(i=>{let n=i.getBoundingClientRect();t.push({left:n.left-e.left,top:n.top-e.top,width:n.width,height:n.height})}),t}get _smartGuidesService(){return this._moduleRegistry.services.smartGuidesService}get smartGuidesEnabled(){var e,t;return(e=(t=this._smartGuidesService)===null||t===void 0?void 0:t.enabled)!==null&&e!==void 0?e:!1}setSmartGuidesEnabled(e){var t;(t=ee(this._smartGuidesService,"SmartGuides","api.setSmartGuidesEnabled"))===null||t===void 0||t.setEnabled(e)}updateSmartGuidesOptions(e){var t;(t=ee(this._smartGuidesService,"SmartGuides","api.updateSmartGuidesOptions"))===null||t===void 0||t.updateOptions(e)}get onDidSnapFloat(){var e,t;return(e=(t=this._smartGuidesService)===null||t===void 0?void 0:t.onDidSnapFloat)!==null&&e!==void 0?e:ai}get onDidSnapTogether(){var e,t;return(e=(t=this._smartGuidesService)===null||t===void 0?void 0:t.onDidSnapTogether)!==null&&e!==void 0?e:ai}_buildFloatingDragTransform(e,t){let i=this.options.transformFloatingGroupDrag,n=!t;if(!(!i&&!(n&&this._smartGuidesService)))return o=>{var r,s;let a=i?.({group:e,proposed:o.proposed,container:o.container,others:o.others,modifiers:o.modifiers}),d=a?C(C({},o.proposed),a):o.proposed,l=n?(r=this._smartGuidesService)===null||r===void 0?void 0:r.transformFloatingGroupDrag({group:e,proposed:d,container:o.container,others:o.others,modifiers:o.modifiers}):void 0;return(s=l??a)!==null&&s!==void 0?s:void 0}}get _floatingGroupService(){return this._moduleRegistry.services.floatingGroupService}get _popoutWindowService(){return this._moduleRegistry.services.popoutWindowService}get _watermarkService(){return this._moduleRegistry.services.watermarkService}get _edgeGroupService(){return this._moduleRegistry.services.edgeGroupService}get _rootDropTargetService(){return this._moduleRegistry.services.rootDropTargetService}get _advancedDnDService(){return this._moduleRegistry.services.advancedDnDService}get _dndCompassService(){return this._moduleRegistry.services.dndCompassService}canDropOnGroup(e,t,i){return e.model.canDisplayContentOverlay(i,t)}getDropOverlayElement(e){var t,i;let n=e.element.querySelector(".dv-content-container");if(n)return((t=this.options.theme)===null||t===void 0?void 0:t.dndPanelOverlay)==="group"&&(i=n.parentElement)!==null&&i!==void 0?i:n}getTabsListElement(e){return e.model.header.hidden?void 0:e.model.tabsListElement}relayoutGroup(e){e.relayout()}setForcedOverflow(e,t){e.model.header.setForcedOverflow(t)}getLayoutElement(){return this.gridview.element}getDropPositionResolver(){var e;if(this.options.dropPositionResolver)return this.options.dropPositionResolver;let t=(e=this._dndCompassService)===null||e===void 0?void 0:e.resolver,i=this._moduleRegistry.services.autoEdgeGroupService;return t&&i?{resolve:n=>{var o;return(o=i.resolveEdge(n))!==null&&o!==void 0?o:t.resolve(n)}}:t??i?.resolver}wireEdgeDropTarget(e){return[e.onWillShowOverlay(t=>{this.gridview.length>0&&t.position==="center"||this._onWillShowOverlay.fire(new Te(t,{kind:"edge",panel:void 0,api:this._api,group:void 0,getData:N}))}),e.onDrop(t=>this.dockToLayoutEdge(t.nativeEvent,t.position,t.edgeGroup))]}createEdgeDropTarget(e,t){let i={acceptedTargetZones:[t],canDisplayOverlay:()=>{var r;return((r=N())===null||r===void 0?void 0:r.viewId)===this.id},getPositionResolver:()=>({resolve:()=>({position:t,edge:!0,edgeGroup:!0})})},n=[pe.createDropTarget(e,i),ie.createDropTarget(e,i)],o=new P(...n);for(let r of n)o.addDisposables(...this.wireEdgeDropTarget(r));return o}dockToLayoutEdge(e,t,i=!1){let n=new at({nativeEvent:e,position:t,panel:void 0,api:this._api,group:void 0,getData:N,kind:"edge",edgeGroup:i});if(this._onWillDrop.fire(n),n.defaultPrevented)return;let o=N();if(o){var r;this.moveGroupOrPanel({from:{groupId:o.groupId,panelId:(r=o.panelId)!==null&&r!==void 0?r:void 0},to:{group:this.orthogonalize(t),position:"center"}})}else this._onDidDrop.fire(new $e({nativeEvent:e,position:t,panel:void 0,api:this._api,group:void 0,getData:N}))}get headerActionsService(){return this._moduleRegistry.services.headerActionsService}get _layoutHistoryService(){return this._moduleRegistry.services.layoutHistoryService}undo(){var e;(e=ee(this._layoutHistoryService,"LayoutHistory","api.undo"))===null||e===void 0||e.undo()}redo(){var e;(e=ee(this._layoutHistoryService,"LayoutHistory","api.redo"))===null||e===void 0||e.redo()}get canUndo(){var e,t;return(e=(t=this._layoutHistoryService)===null||t===void 0?void 0:t.canUndo)!==null&&e!==void 0?e:!1}get canRedo(){var e,t;return(e=(t=this._layoutHistoryService)===null||t===void 0?void 0:t.canRedo)!==null&&e!==void 0?e:!1}clearHistory(){var e;(e=this._layoutHistoryService)===null||e===void 0||e.clear()}get onDidChangeHistory(){var e,t;return(e=(t=this._layoutHistoryService)===null||t===void 0?void 0:t.onDidChangeHistory)!==null&&e!==void 0?e:Os}get hasEdgeDragReveal(){return!!this._moduleRegistry.services.autoEdgeGroupService}isGridEmpty(){return this.gridview.length===0}rootDropTargetOverrideTarget(){var e;return(e=this.rootDropTargetContainer)===null||e===void 0?void 0:e.model}dispatchUnhandledDragOver(e,t){let i=new Xt(e,"edge",t,N);return this._onUnhandledDragOver.fire(i),i.isAccepted}fireWillDragPanel(e){this._onWillDragPanel.fire(e)}fireWillDragGroup(e){this._onWillDragGroup.fire(e)}fireWillDrop(e){this._onWillDrop.fire(e)}fireWillShowOverlay(e){this._onWillShowOverlay.fire(e)}buildGroupDragGhost(e){var t;return(t=this._advancedDnDService)===null||t===void 0?void 0:t.buildGroupDragGhost(e)}resolveDropOverlayModel(e,t){var i;return(i=this._advancedDnDService)===null||i===void 0?void 0:i.resolveOverlayModel(e,t)}get rootElement(){var e,t;return(e=(t=this._shellManager)===null||t===void 0?void 0:t.element)!==null&&e!==void 0?e:this.element}ownsElement(e){if(this.rootElement.contains(e))return!0;let t=this.rootElement.ownerDocument,i=e.ownerDocument;return!i||i===t?!1:this.getPopoutWindows().some(n=>n.document===i)}adjacentGroup(e,t){let i=this.getGridviewForGroup(e);if(!i.element.contains(e.element))return;let n=R(e.element),o=(t?i.previous(n):i.next(n)).view;if(!(i!==this.gridview&&o===e))return o}adjacentGroupInDirection(e,t){if(e.api.location.type!=="grid")return;let i=e.element.getBoundingClientRect(),n=i.left+i.width/2,o=i.top+i.height/2,r,s=Number.POSITIVE_INFINITY;for(let a of this.groups){if(a===e||a.api.location.type!=="grid")continue;let d=a.element.getBoundingClientRect(),l=d.left+d.width/2-n,h=d.top+d.height/2-o,c;switch(t){case"left":c=l<0&&Math.abs(l)>=Math.abs(h);break;case"right":c=l>0&&Math.abs(l)>=Math.abs(h);break;case"up":c=h<0&&Math.abs(h)>=Math.abs(l);break;default:c=h>0&&Math.abs(h)>=Math.abs(l);break}if(!c)continue;let v=l*l+h*h;v<s&&(s=v,r=a)}return r}showDropPreview(e,t){var i,n;return(i=(n=this._advancedDnDService)===null||n===void 0?void 0:n.showPreviewOverlay(e,t))!==null&&i!==void 0?i:O.NONE}announce(e){var t;(t=this._moduleRegistry.services.liveRegionService)===null||t===void 0||t.announce(e)}dockPanel(e,t,i){this.moveGroupOrPanel({from:{groupId:e.group.id,panelId:e.id},to:{group:t,position:i}})}floatPanel(e){this.addFloatingGroup(e)}get contextMenuService(){return this._moduleRegistry.services.contextMenuService}get pinnedTabsService(){return this._moduleRegistry.services.pinnedTabsService}get isPinningActive(){var e;return!!(!((e=this.options.pinnedTabs)===null||e===void 0)&&e.enabled)&&!!this.pinnedTabsService}get advancedOverflowService(){return this._moduleRegistry.services.advancedOverflowService}setPanelPinned(e,t){e.isPinned===t||!this.isPinningActive||(e.setPinned(t),this._onDidPanelPinnedChange.fire({panel:e,isPinned:t}))}get mountElement(){return this.gridview.element}hasVisibleGridGroup(){return this.groups.some(e=>e.api.location.type==="grid"&&e.api.isVisible)}isLastGridGroup(e){return e.api.location.type!=="grid"?!1:!this.groups.some(t=>t!==e&&t.api.location.type==="grid")}fireLayoutChange(e){this._bufferOnDidLayoutChange.fire(e)}get popoutRestorationPromise(){var e,t;return(e=(t=this._popoutWindowService)===null||t===void 0?void 0:t.restorationPromise)!==null&&e!==void 0?e:Promise.resolve()}constructor(e,t){var i,n,o,r,s,a;super(e,{proportionalLayout:(i=t.proportionalLayout)!==null&&i!==void 0?i:!0,orientation:"HORIZONTAL",styles:t.hideBorders?{separatorBorder:"transparent"}:void 0,disableAutoResizing:t.disableAutoResizing,locked:t.locked,margin:(n=(o=t.theme)===null||o===void 0?void 0:o.gap)!==null&&n!==void 0?n:0,className:t.className}),this.nextGroupId=Pt(),this._deserializer=new ln(this),this._moduleRegistry=new Ur,this._onWillDragPanel=new m,this.onWillDragPanel=this._onWillDragPanel.event,this._onWillDragGroup=new m,this.onWillDragGroup=this._onWillDragGroup.event,this._onDidDrop=new m,this.onDidDrop=this._onDidDrop.event,this._onWillDrop=new m,this.onWillDrop=this._onWillDrop.event,this._mutationDepth=0,this._syncMutationDepth=0,this._pendingLocationChanges=new Map,this._openingPopoutWindows=new Set,this._origin="user",this._originDepth=0,this._onWillMutateLayout=new m,this.onWillMutateLayout=this._onWillMutateLayout.event,this._onDidMutateLayout=new m,this.onDidMutateLayout=this._onDidMutateLayout.event,this._onWillShowOverlay=new m,this.onWillShowOverlay=this._onWillShowOverlay.event,this._onUnhandledDragOver=new m,this.onUnhandledDragOver=this._onUnhandledDragOver.event,this._onDidRemovePanel=new m,this.onDidRemovePanel=this._onDidRemovePanel.event,this._onDidAddPanel=new m,this.onDidAddPanel=this._onDidAddPanel.event,this._onDidPopoutGroupSizeChange=new m,this.onDidPopoutGroupSizeChange=this._onDidPopoutGroupSizeChange.event,this._onDidPopoutGroupPositionChange=new m,this.onDidPopoutGroupPositionChange=this._onDidPopoutGroupPositionChange.event,this._onDidAddPopoutGroup=new m,this.onDidAddPopoutGroup=this._onDidAddPopoutGroup.event,this._onDidRemovePopoutGroup=new m,this.onDidRemovePopoutGroup=this._onDidRemovePopoutGroup.event,this._onDidChangePopouts=new m,this.onDidChangePopouts=this._onDidChangePopouts.event,this._onDidOpenPopoutWindowFail=new m,this.onDidOpenPopoutWindowFail=this._onDidOpenPopoutWindowFail.event,this._onWillClosePopoutWindow=new m,this.onWillClosePopoutWindow=this._onWillClosePopoutWindow.event,this._onDidStartFloatingGroupDrag=new m,this.onDidStartFloatingGroupDrag=this._onDidStartFloatingGroupDrag.event,this._onDidEndFloatingGroupDrag=new m,this.onDidEndFloatingGroupDrag=this._onDidEndFloatingGroupDrag.event,this._onDidLayoutFromJSON=new m,this.onDidLayoutFromJSON=this._onDidLayoutFromJSON.event,this._onDidActivePanelChange=new m({replay:!0}),this.onDidActivePanelChange=this._onDidActivePanelChange.event,this._onDidPanelPinnedChange=new m,this.onDidPanelPinnedChange=this._onDidPanelPinnedChange.event,this._onDidMovePanel=new m,this.onDidMovePanel=this._onDidMovePanel.event,this._onDidCreateTabGroup=new m,this.onDidCreateTabGroup=this._onDidCreateTabGroup.event,this._onDidDestroyTabGroup=new m,this.onDidDestroyTabGroup=this._onDidDestroyTabGroup.event,this._onDidAddPanelToTabGroup=new m,this.onDidAddPanelToTabGroup=this._onDidAddPanelToTabGroup.event,this._onDidRemovePanelFromTabGroup=new m,this.onDidRemovePanelFromTabGroup=this._onDidRemovePanelFromTabGroup.event,this._onDidTabGroupChange=new m,this.onDidTabGroupChange=this._onDidTabGroupChange.event,this._onDidTabGroupCollapsedChange=new m,this.onDidTabGroupCollapsedChange=this._onDidTabGroupCollapsedChange.event,this._onDidMaximizedGroupChange=new m,this.onDidMaximizedGroupChange=this._onDidMaximizedGroupChange.event,this._inShellLayout=!1,this._onDidRemoveGroup=new m,this.onDidRemoveGroup=this._onDidRemoveGroup.event,this._onDidEdgeGroupAutoHideChange=new m,this.onDidEdgeGroupAutoHideChange=this._onDidEdgeGroupAutoHideChange.event,this._onDidAddGroup=new m,this.onDidAddGroup=this._onDidAddGroup.event,this._onDidOptionsChange=new m,this.onDidOptionsChange=this._onDidOptionsChange.event,this._onDidActiveGroupChange=new m,this.onDidActiveGroupChange=this._onDidActiveGroupChange.event,this._peekingGroups=new Set,this._moving=!1,this._options=t,this._tabGroupColorPalette=Is(t);let d=t.modules,l=d??[...xs,...pn()];for(let v of l)this._moduleRegistry.register(v);this._moduleRegistry.initialize(this),this.reportMissingOptionModules(t);let h=this._popoutWindowService;h&&this.addDisposables(h.onDidRemove(v=>{this._onDidRemovePopoutGroup.fire({id:v.popoutGroup.id,group:v.popoutGroup,window:v.getWindow()})})),this.popupService=new On(this.element),this.addDisposables(this.popupService,O.from(()=>{for(let v of this._openingPopoutWindows)v.dispose();this._openingPopoutWindows.clear()})),this._api=new Ke(this),this.disableResizing=!0,this.element.remove(),this._shellManager=new Es(e,this.element,(v,p)=>this._layoutFromShell(v,p),(r=(s=t.theme)===null||s===void 0?void 0:s.gap)!==null&&r!==void 0?r:0,(a=t.theme)===null||a===void 0?void 0:a.edgeGroupCollapsedSize),this._shellManager.locked=!!t.locked,this.popupService.updateRoot(this._shellManager.element),this._shellThemeClassnames=new Be(this._shellManager.element),this.rootDropTargetContainer=new ri(this._shellManager.element,{disabled:!0}),this.floatingDropTargetContainer=new ri(this._shellManager.element,{disabled:!1}),this.overlayRenderContainer=new En(this._shellManager.element,this),this._floatingOverlayHost=document.createElement("div"),this._floatingOverlayHost.className="dv-floating-overlay-host",this._shellManager.element.appendChild(this._floatingOverlayHost),x(this.gridview.element,"dv-dockview",!0),x(this.element,"dv-debug",!!t.debug),this.updateTheme(),t.debug&&this.addDisposables(new ks(this)),this.addDisposables(O.from(()=>this._pendingLocationChanges.clear()),this.rootDropTargetContainer,this.floatingDropTargetContainer,z(this._shellManager.element,"dragend",()=>{var v,p;(v=this.rootDropTargetContainer.model)===null||v===void 0||v.clear(),(p=this.floatingDropTargetContainer.model)===null||p===void 0||p.clear()},!0),this.overlayRenderContainer,this._onWillDragPanel,this._onWillDragGroup,this._onWillShowOverlay,this._onDidActivePanelChange,this._onDidPanelPinnedChange,this._onDidAddPanel,this._onDidRemovePanel,this._onDidLayoutFromJSON,this._onDidDrop,this._onWillDrop,this._onWillMutateLayout,this._onDidMutateLayout,this._onDidMovePanel,this._onDidMovePanel.event(()=>{this.debouncedUpdateAllPositions()}),this._onDidAddGroup,this._onDidRemoveGroup,this._onDidEdgeGroupAutoHideChange,this._onDidActiveGroupChange,this._onUnhandledDragOver,this._onDidMaximizedGroupChange,this._onDidPopoutGroupSizeChange,this._onDidPopoutGroupPositionChange,this._onDidAddPopoutGroup,this._onDidRemovePopoutGroup,this._onDidChangePopouts,this._onDidAddPopoutGroup.event(()=>this._onDidChangePopouts.fire()),this._onDidRemovePopoutGroup.event(()=>this._onDidChangePopouts.fire()),this._onDidOpenPopoutWindowFail,this._onDidStartFloatingGroupDrag,this._onDidEndFloatingGroupDrag,this._onDidCreateTabGroup,this._onDidDestroyTabGroup,this._onDidAddPanelToTabGroup,this._onDidRemovePanelFromTabGroup,this._onDidTabGroupChange,this._onDidTabGroupCollapsedChange,q.any(this.onDidPopoutGroupSizeChange,this.onDidPopoutGroupPositionChange)(()=>{this.fireLayoutChange("geometry")}),q.any(this.onDidCreateTabGroup,this.onDidDestroyTabGroup,this.onDidAddPanelToTabGroup,this.onDidRemovePanelFromTabGroup,this.onDidTabGroupChange,this.onDidTabGroupCollapsedChange)(()=>{this.fireLayoutChange("structure")}),this._onDidOptionsChange,this.onDidAdd(v=>{this._moving||this._onDidAddGroup.fire(v)}),this.onDidRemove(v=>{this._moving||this._onDidRemoveGroup.fire(v)}),this.onDidActiveChange(v=>{this._moving||this._onDidActiveGroupChange.fire(v)}),this.onDidMaximizedChange(v=>{this._onDidMaximizedGroupChange.fire({group:v.panel,isMaximized:v.isMaximized})}),q.any(this.onDidAddPanel,this.onDidRemovePanel,this.onDidAddGroup,this.onDidRemove,this.onDidRemoveGroup,this.onDidMovePanel)(()=>{this._bufferOnDidLayoutChange.fire("structure")}),this.onDidActivePanelChange(()=>{this._bufferOnDidLayoutChange.fire("activePanel")}),O.from(()=>{var v;this._moduleRegistry.dispose(),(v=this._shellManager)===null||v===void 0||v.dispose()}),this._onWillClosePopoutWindow);let c=this._rootDropTargetService;c&&this.addDisposables(...this.wireEdgeDropTarget(c)),this._moduleRegistry.postConstruct(this),this._shellManager.layoutFromElement()}setVisible(e,t){switch(e.api.location.type){case"grid":super.setVisible(e,t);break;case"floating":{let i=this.floatingGroups.find(n=>n.group===e);i&&(i.overlay.setVisible(t),e.api._onDidVisibilityChange.fire({isVisible:t}));break}case"popout":console.warn("dockview: You cannot hide a group that is in a popout window");break;case"edge":break}}getPopupServiceForGroup(e){var t,i;return(t=(i=this._popoutWindowService)===null||i===void 0||(i=i.findByGroup(e))===null||i===void 0?void 0:i.popupService)!==null&&t!==void 0?t:this.popupService}addPopoutGroup(e,t){return this.mutationAsync("popout",()=>this._doAddPopoutGroup(e,t))}getPopouts(){var e,t;return(e=(t=this._popoutWindowService)===null||t===void 0?void 0:t.entries.map(i=>({id:i.popoutGroup.id,group:i.popoutGroup,window:i.getWindow()})))!==null&&e!==void 0?e:[]}getPopoutWindows(){return this.getPopouts().map(e=>e.window)}_doAddPopoutGroup(e,t){var i,n,o,r,s;let a=ee(this._popoutWindowService,"PopoutWindow","api.addPopoutGroup");if(!a||e instanceof Ne&&e.model.location.type==="edge")return Promise.resolve(!1);if(e instanceof be&&e.group.size===1&&this.closeEmptyGroups)return this.addPopoutGroup(e.group,t);let d=ro(this.gridview.element),l=this.element;function h(){var w,f;if(t?.position)return t.position;let G=(e instanceof Ne?e.element:(w=(f=e.group)===null||f===void 0?void 0:f.element)!==null&&w!==void 0?w:l).getBoundingClientRect();return{left:window.screenX+G.left,top:window.screenY+G.top,width:G.width,height:G.height}}let c=h(),v=(i=t==null||(n=t.overridePopoutGroup)===null||n===void 0?void 0:n.id)!==null&&i!==void 0?i:this.getNextGroupId(),p=(o=t?.popoutUrl)!==null&&o!==void 0?o:(r=this.options)===null||r===void 0?void 0:r.popoutUrl,g=p??"/popout.html",u=new go(`${this.id}-${v}`,d??"",{url:g,left:c.left,top:c.top,width:c.width,height:c.height,onDidOpen:t?.onDidOpen,onWillClose:w=>{var f;t==null||(f=t.onWillClose)===null||f===void 0||f.call(t,w),this._onWillClosePopoutWindow.fire(w)},nonce:(s=this.options)===null||s===void 0?void 0:s.nonce,styleRoot:()=>this.element.getRootNode()}),b=new P(u,u.onDidClose(()=>{b.dispose()}));this._openingPopoutWindows.add(b);let _=Ct(g);return(_?Promise.resolve(null):u.open()).then(w=>{var f,G;if(this._openingPopoutWindows.delete(b),this.isDisposed)return b.dispose(),!1;if(u.isDisposed){let X=u.failure;return X&&!this.isDisposed&&(Mn(X),this._onDidOpenPopoutWindowFail.fire(X)),!1}let k=(f=t?.referenceGroup)!==null&&f!==void 0?f:e instanceof be?e.group:e,I=e.api.location.type,S=k.element.parentElement!==null,y;if(t?.overridePopoutGridview){var E;y=(E=t.overridePopoutGroup)!==null&&E!==void 0?E:k}else S?t?.overridePopoutGroup?y=t.overridePopoutGroup:(y=this.createGroup({id:v}),w&&this._onDidAddGroup.fire(y)):y=k;if(w===null){var T;return this.handleBlockedPopout({group:y,referenceGroup:k,options:t,popoutWindowDisposable:b,failure:_?{reason:"url-refused",error:_}:(T=u.failure)!==null&&T!==void 0?T:{reason:"blocked"}}),!1}let A=document.createElement("div");A.className="dv-overlay-render-container";let V=new En(A,this);y.model.renderContainer=V;let M=(G=t?.overridePopoutGridview)!==null&&G!==void 0?G:this.createNestedGridview();t?.overridePopoutGridview?M.locked=this.gridview.locked:M.addView(y,Y.Distribute,[0]),M.element.style.width="100%",M.element.style.height="100%",M.layout(u.window.innerWidth,u.window.innerHeight);let H=!1,W=()=>{H||(H=!0,M.dispose())},L,$=[];if(!t?.overridePopoutGroup&&!t?.overridePopoutGridview&&S)if(e instanceof be){let X=e.group;this.movingLock(()=>{let K=k.model.removePanel(e);y.model.openPanel(K)}),$=[{panel:e,from:X}]}else switch(this.movingLock(()=>vt({from:k,to:y})),$=y.panels.map(X=>({panel:X,from:k})),I){case"grid":k.api.setVisible(!1);break;case"floating":case"popout":var U;L=(U=this.floatingGroups.find(X=>X.group.api.id===e.api.id))===null||U===void 0?void 0:U.overlay.toJSON(),this.removeGroup(k);break}w.classList.add("dv-dockview"),w.style.overflow="hidden",w.appendChild(A),w.appendChild(M.element);let te=document.createElement("div"),ge=new ri(te,{disabled:this.rootDropTargetContainer.disabled});w.appendChild(te),y.model.dropTargetContainer=ge;let Oe=new On(w,u.window);if(b.addDisposables(Oe),y.model.location={type:"popout",getWindow:()=>u.window,popoutUrl:p},t?.overridePopoutGridview){let X=this.groups.filter(K=>M.element.contains(K.element));for(let K of X)K.model.renderContainer=V,K.model.dropTargetContainer=ge,K.model.location={type:"popout",getWindow:()=>u.window,popoutUrl:p}}S&&e.api.location.type==="grid"&&e.api.setVisible(!1),this.doSetGroupAndPanelActive(y);let pt=a.observeGridviewSize(u,M,V);pt&&b.addDisposables(pt);let ut=new B;b.addDisposables(ut);let gt=X=>{ut.value=new P(X.api.onDidActiveChange(K=>{if(K.isActive){var hi;(hi=u.window)===null||hi===void 0||hi.focus()}}),X.api.onWillFocus(()=>{var K;(K=u.window)===null||K===void 0||K.focus()}))};gt(y);let mt={},li=S&&k&&this.getPanel(k.id),De={window:u,popoutGroup:y,gridview:M,overlayRenderContainer:V,dropTargetContainer:ge,getWindow:()=>u.window,popoutUrl:p,referenceGroup:li?k.id:void 0,popupService:Oe,setAnchorGroup:X=>{De.popoutGroup=X,gt(X)},disposable:{dispose:()=>(b.dispose(),mt.returnedGroup)}},Un=so(u.window);b.addDisposables(Un,ao(u.window,()=>{this._onDidPopoutGroupSizeChange.fire({width:u.window.innerWidth,height:u.window.innerHeight,group:De.popoutGroup})}),Un.event(()=>{this._onDidPopoutGroupPositionChange.fire({screenX:u.window.screenX,screenY:u.window.screenY,group:De.popoutGroup})}),z(u.window,"resize",()=>{M.layout(u.window.innerWidth,u.window.innerHeight)}),V,O.from(()=>this.disposePopoutWindow({group:y,referenceGroup:k,popoutGridview:M,isGroupAddedToDom:S,floatingBox:L,disposePopoutGridview:W,closeResult:mt}))),a.add(De),this._onDidAddPopoutGroup.fire({id:De.popoutGroup.id,group:De.popoutGroup,window:De.getWindow()});for(let{panel:X,from:K}of $)this.fireDidMovePanel(X,K);return!0}).catch(w=>(this._openingPopoutWindows.delete(b),console.error("dockview: failed to create popout.",w),!1))}handleBlockedPopout(e){let{group:t,referenceGroup:i,options:n,popoutWindowDisposable:o,failure:r}=e;if(Mn(r),o.dispose(),this._onDidOpenPopoutWindowFail.fire(r),n?.overridePopoutGridview){let s=n.overridePopoutGridview,a=this.groups.filter(d=>s.element.contains(d.element));for(let d of a)this.movingLock(()=>{s.remove(d),this.redockGroupToMainGrid(d)});s.dispose(),i&&!i.api.isVisible&&i.api.setVisible(!0);return}t===i?this.gridview.element.contains(t.element)||(this.movingLock(()=>this.doAddGroup(t,[0])),t.model.location={type:"grid"}):(this.movingLock(()=>vt({from:t,to:i})),t.model.size===0&&this._groups.has(t.id)&&(t.dispose(),this._groups.delete(t.id),this._onDidRemoveGroup.fire(t))),i.api.isVisible||i.api.setVisible(!0)}redockGroupToMainGrid(e){e.model.renderContainer=this.overlayRenderContainer,e.model.dropTargetContainer=this.rootDropTargetContainer,e.model.location={type:"grid"},this.doAddGroup(e,[0])}disposePopoutWindow(e){var t;let{group:i,referenceGroup:n,popoutGridview:o,isGroupAddedToDom:r,floatingBox:s,disposePopoutGridview:a,closeResult:d}=e;if(this.isDisposed){a();return}let l=!!(!((t=this._popoutWindowService)===null||t===void 0)&&t.entries.find(g=>g.gridview===o)),h=this.groups.filter(g=>o.element.contains(g.element)),c=h.includes(i),v=c&&h.length===1;if(!l){c&&this.getPanel(i.id)&&(i.model.renderContainer=this.overlayRenderContainer,i.model.dropTargetContainer=this.rootDropTargetContainer,d.returnedGroup=i),a();return}let p=[];for(let g of h)if(g!==i){this.movingLock(()=>{this.doRemoveGroup(g,{skipDispose:!0,skipActive:!0,skipPopoutReturn:!0}),this.redockGroupToMainGrid(g)});for(let u of g.panels)p.push({panel:u,from:g})}if(c&&r&&this.getPanel(n.id)){let g=[...i.panels];this.movingLock(()=>vt({from:i,to:n}));for(let u of g)p.push({panel:u,from:i});n.api.isVisible||n.api.setVisible(!0),this.getPanel(i.id)&&this.doRemoveGroup(i,{skipPopoutAssociated:!0})}else if(c&&this.getPanel(i.id)){if(i.model.renderContainer=this.overlayRenderContainer,i.model.dropTargetContainer=this.rootDropTargetContainer,d.returnedGroup=i,s&&v)this.addFloatingGroup(i,{height:s.height,width:s.width,position:s});else{this.doRemoveGroup(i,{skipDispose:!0,skipActive:!0,skipPopoutReturn:!0}),i.model.location={type:"grid"},this.movingLock(()=>{this.doAddGroup(i,[0])});for(let g of i.panels)p.push({panel:g,from:i})}this.doSetGroupAndPanelActive(i)}a();for(let{panel:g,from:u}of p)this.fireDidMovePanel(g,u)}addFloatingGroup(e,t){this.mutation("float",()=>this._doAddFloatingGroup(e,t))}_doAddFloatingGroup(e,t){if(!ee(this._floatingGroupService,"FloatingGroup","api.addFloatingGroup")||e instanceof Ne&&e.model.location.type==="edge")return;let i,n=[];if(e instanceof be){let d=e.group;i=this.createGroup(),this._onDidAddGroup.fire(i),this.movingLock(()=>this.removePanel(e,{removeEmptyGroup:!1,skipDispose:!0,skipSetActiveGroup:!0})),this.removeGroupIfEmpty(d),this.movingLock(()=>i.model.openPanel(e,{skipSetGroupActive:!0})),n=[{panel:e,from:d}]}else{var o;i=e;let d=(o=this._popoutWindowService)===null||o===void 0?void 0:o.findReferenceGroupId(i),l=d?this.getPanel(d):void 0;typeof t?.skipRemoveGroup=="boolean"&&t.skipRemoveGroup||(l?(this.movingLock(()=>vt({from:e,to:l})),this.doRemoveGroup(e,{skipPopoutReturn:!0,skipPopoutAssociated:!0}),this.doRemoveGroup(l,{skipDispose:!0}),i=l,n=i.panels.map(h=>({panel:h,from:e}))):(this.doRemoveGroup(e,{skipDispose:!0,skipPopoutReturn:!0,skipPopoutAssociated:!1}),n=i.panels.map(h=>({panel:h,from:i}))))}function r(){if(t?.position){let d={};return"left"in t.position?d.left=Math.max(t.position.left,0):"right"in t.position?d.right=Math.max(t.position.right,0):d.left=fe.left,"top"in t.position?d.top=Math.max(t.position.top,0):"bottom"in t.position?d.bottom=Math.max(t.position.bottom,0):d.top=fe.top,typeof t.width=="number"?d.width=Math.max(t.width,0):d.width=fe.width,typeof t.height=="number"?d.height=Math.max(t.height,0):d.height=fe.height,d}return{left:typeof t?.x=="number"?Math.max(t.x,0):fe.left,top:typeof t?.y=="number"?Math.max(t.y,0):fe.top,width:typeof t?.width=="number"?Math.max(t.width,0):fe.width,height:typeof t?.height=="number"?Math.max(t.height,0):fe.height}}let s=r(),a=this.createNestedGridview();a.addView(i,Y.Distribute,[0]),this.mountFloatingWindow(a,i,[i],s,{dragHandle:t?.dragHandle,inDragMode:t?.inDragMode,skipActiveGroup:t?.skipActiveGroup,disableSmartGuides:t?.disableSmartGuides});for(let{panel:d,from:l}of n)this.fireDidMovePanel(d,l)}get closeEmptyGroups(){return this.options.closeEmptyGroups!==!1}keepEmptyGroups(e){var t;return(t=e.keepEmptyGroups)!==null&&t!==void 0?t:!this.closeEmptyGroups}removeGroupIfEmpty(e){e.model.size===0&&this.closeEmptyGroups&&this.doRemoveGroup(e,{skipActive:!0})}get locked(){return this.gridview.locked}set locked(e){this.gridview.locked=e,this._shellManager&&(this._shellManager.locked=e);for(let t of this.nestedGridviews())t.locked=e}nestedGridviews(){var e,t;return[...this.floatingGroups.map(i=>i.gridview),...((e=(t=this._popoutWindowService)===null||t===void 0?void 0:t.entries)!==null&&e!==void 0?e:[]).map(i=>i.gridview)]}createNestedGridview(e="HORIZONTAL"){var t,i;return new Mt(this.gridview.proportionalLayout,this.options.hideBorders?{separatorBorder:"transparent"}:void 0,e,this.gridview.locked,(t=(i=this.options.theme)===null||i===void 0?void 0:i.gap)!==null&&t!==void 0?t:0)}mountFloatingWindow(e,t,i,n,o){var r,s,a,d,l,h,c,v,p;let g=ee(this._floatingGroupService,"FloatingGroup","api.addFloatingGroup");if(!g)return;let u=((r=(s=o?.dragHandle)!==null&&s!==void 0?s:this.options.floatingGroupDragHandle)!==null&&r!==void 0?r:"titlebar")==="titlebar"?new Fr(this,t):void 0,b=new ii(C(C({container:(a=this._floatingOverlayHost)!==null&&a!==void 0?a:this.gridview.element,content:e.element,header:u?.element},n),{},{minimumInViewportWidth:this.options.floatingGroupBounds==="boundedWithinViewport"?void 0:(d=(l=this.options.floatingGroupBounds)===null||l===void 0?void 0:l.minimumWidthWithinViewport)!==null&&d!==void 0?d:100,minimumInViewportHeight:this.options.floatingGroupBounds==="boundedWithinViewport"?void 0:(h=(c=this.options.floatingGroupBounds)===null||c===void 0?void 0:c.minimumHeightWithinViewport)!==null&&h!==void 0?h:100,transformDragPosition:this._buildFloatingDragTransform(t,(v=o?.disableSmartGuides)!==null&&v!==void 0?v:!1),getSiblingBoxes:()=>this._gatherFloatingGroupBoxes(t)})),_=(p=u?.element)!==null&&p!==void 0?p:t.element.querySelector(".dv-void-container");if(!_)throw new Error("dockview: failed to find drag handle");b.setupDrag(_,{inDragMode:typeof o?.inDragMode=="boolean"?o.inDragMode:!1});let w=g.add(t,b,e);w.addDisposables(b.onDidStartMoving(()=>this._onDidStartFloatingGroupDrag.fire(t)),b.onDidChangeEnd(()=>this._onDidEndFloatingGroupDrag.fire(t))),u&&(w.setTitleBar(u),w.addDisposables(u,O.from(()=>w.setTitleBar(void 0)),u.onDragStart(f=>{this._onWillDragGroup.fire({nativeEvent:f,group:w.group})})));for(let f of i)f.model.location={type:"floating"};o?.skipActiveGroup||this.doSetGroupAndPanelActive(t)}orthogonalize(e,t){switch(this.gridview.normalize(),e){case"top":case"bottom":this.gridview.orientation==="HORIZONTAL"&&this.gridview.insertOrthogonalSplitviewAtRoot();break;case"left":case"right":this.gridview.orientation==="VERTICAL"&&this.gridview.insertOrthogonalSplitviewAtRoot();break;default:break}switch(e){case"top":case"left":case"center":return this.createGroupAtLocation([0],void 0,t);case"bottom":case"right":return this.createGroupAtLocation([this.gridview.length],void 0,t);default:throw new Error(`dockview: unsupported position ${e}`)}}updateOptions(e){var t,i;super.updateOptions(e),this.reportMissingOptionModules(e),(t=this._floatingGroupService)===null||t===void 0||t.updateBounds(e),(i=this._rootDropTargetService)===null||i===void 0||i.setOptions(e);let n=this.options.disableDnd,o=this.options.dndStrategy,r=this.isPinningActive;this._options=C(C({},this.options),e);let s=this.options.disableDnd,a=this.options.dndStrategy;if((n!==s||o!==a)&&this.updateDragAndDropState(),"proportionalLayout"in e){let c=this.gridview.proportionalLayout;for(let v of this.nestedGridviews())v.proportionalLayout=c}if("theme"in e&&this.updateTheme(),"createRightHeaderActionComponent"in e||"createLeftHeaderActionComponent"in e||"createPrefixHeaderActionComponent"in e){var d;(d=this.headerActionsService)===null||d===void 0||d.refreshAll()}if("createWatermarkComponent"in e){var l;(l=this._watermarkService)===null||l===void 0||l.refresh();for(let c of this.groups)c.model.refreshWatermark()}if("tabGroupColors"in e||"tabGroupAccent"in e){var h;this._tabGroupColorPalette.setEntries((h=this._options.tabGroupColors)!==null&&h!==void 0?h:nt),this._tabGroupColorPalette.enabled=this._options.tabGroupAccent!=="off";for(let c of this.groups)c.model.refreshTabGroupAccent()}if(this.isPinningActive!==r)for(let c of this.groups)c.model.batchPinChanges(()=>{for(let v of c.panels)if(v.isPinned&&v instanceof be){let p=v.api.isPinned;v.api._onDidChangePinned.fire({isPinned:p}),this._onDidPanelPinnedChange.fire({panel:v,isPinned:p})}});this._onDidOptionsChange.fire(),this._layoutFromShell(this.gridview.width,this.gridview.height)}reportMissingOptionModules(e){Zr(e,t=>this._moduleRegistry.has(t))}layout(e,t,i){var n;this._shellManager&&!this._inShellLayout?this._shellManager.layout(e,t):super.layout(e,t,i),this._syncFloatingOverlayHost(),(n=this._moduleRegistry)===null||n===void 0||(n=n.services.floatingGroupService)===null||n===void 0||n.constrainBounds()}_syncFloatingOverlayHost(){if(!this._floatingOverlayHost||!this._shellManager)return;let e=this._shellManager.element.getBoundingClientRect(),t=this.element.getBoundingClientRect(),i=this._floatingOverlayHost;i.style.left=`${t.left-e.left}px`,i.style.top=`${t.top-e.top}px`,i.style.width=`${t.width}px`,i.style.height=`${t.height}px`}_layoutFromShell(e,t){this._inShellLayout=!0,this.layout(e,t,!0),this._inShellLayout=!1}forceRelayout(){this._shellManager?this._layoutFromShell(this.width,this.height):super.forceRelayout()}addEdgeGroup(e,t){let i=this._edgeGroupService;if(!i)throw new Error(cn("EdgeGroup","api.addEdgeGroup"));if(i.has(e))throw new Error(`dockview: edge group already exists at position '${e}'`);return this.mutation("add",()=>{let n=this.createGroup({id:t.id});n.model.location={type:"edge",position:e},n.model.headerPosition=e;let o=n.onDidChange(a=>{var d;if(!a)return;let l=ct(e)?a.width:a.height;typeof l=="number"&&((d=this._shellManager)===null||d===void 0||d.resizeEdgeGroup(e,l))}),r=n.model.onDidRemovePanel(()=>{n.model.isEmpty&&(i.isAutoReveal(n)?queueMicrotask(()=>{var a;n.model.isEmpty&&(!((a=this._edgeGroupService)===null||a===void 0)&&a.includes(n))&&this.removeEdgeGroup(e)}):this.setEdgeGroupCollapsed(n,!0))});i.add(e,n,new P(r,o)),t.autoHide!==void 0&&i.setAutoHide(n,t.autoHide),t.autoReveal!==void 0&&i.setAutoReveal(n,t.autoReveal),this._onDidAddGroup.fire(n);let s={element:n.element,get headerPosition(){return n.model.headerPosition},layout:(a,d)=>n.layout(a,d)};return this._shellManager.addEdgeView(e,t,s),n.api})}revealEdgeGroupWithData(e,t,i){let n=this._edgeGroupService;n&&this.mutation("add",()=>{var o;let r=n.get(e);r||(this.addEdgeGroup(e,{id:this.getNextGroupId(),autoReveal:!0,autoHide:i?.autoHide,collapsed:!0}),r=n.get(e)),r&&this.moveGroupOrPanel({from:{groupId:t.groupId,panelId:(o=t.panelId)!==null&&o!==void 0?o:void 0},to:{group:r,position:"center"}})})}getEdgeGroup(e){var t;return(t=this._edgeGroupService)===null||t===void 0||(t=t.get(e))===null||t===void 0?void 0:t.api}getEdgeGroupPanel(e){var t;return(t=this._edgeGroupService)===null||t===void 0?void 0:t.get(e)}pinEdgeGroup(e){var t;(t=ee(this._moduleRegistry.services.autoHideEdgeGroupService,"AutoHideEdgeGroup","api.pinEdgeGroup"))===null||t===void 0||t.pin(e)}autoHideEdgeGroup(e){var t;(t=ee(this._moduleRegistry.services.autoHideEdgeGroupService,"AutoHideEdgeGroup","api.autoHideEdgeGroup"))===null||t===void 0||t.autoHide(e)}peekEdgeGroup(e,t){var i;(i=ee(this._moduleRegistry.services.autoHideEdgeGroupService,"AutoHideEdgeGroup","api.peekEdgeGroup"))===null||i===void 0||i.peek(e,t)}get overlayRoot(){return this.rootElement}getDropZoneRect(){return this.element.getBoundingClientRect()}getEdgeGroupExpandedSize(e){var t,i;return(t=(i=this._shellManager)===null||i===void 0?void 0:i.getEdgeGroupExpandedSize(e))!==null&&t!==void 0?t:0}repositionPanelOverlay(e,t,i){this.overlayRenderContainer.repositionPanelOverlay(e.api.id,t,i)}setEdgeGroupVisible(e,t){this._shellManager.setEdgeGroupVisible(e,t)}isEdgeGroupVisible(e){return this._shellManager.isEdgeGroupVisible(e)}removeEdgeGroup(e){let t=ee(this._edgeGroupService,"EdgeGroup","api.removeEdgeGroup");if(!t)return;let i=t.get(e);if(!i)throw new Error(`dockview: no edge group exists at position '${e}'`);this.mutation("remove",()=>{for(let n of[...i.panels])this.removePanel(n,{removeEmptyGroup:!1,skipDispose:!1});this._shellManager.removeEdgeView(e),t.remove(e),i.dispose(),this._groups.delete(i.id),this._onDidRemoveGroup.fire(i),this.activateFallbackGroupIfRemoved(i)})}setEdgeGroupCollapsed(e,t){var i;let n=(i=this._edgeGroupService)===null||i===void 0?void 0:i.findPositionOf(e);n&&this._shellManager.isEdgeGroupCollapsed(n)!==t&&(this._shellManager.setEdgeGroupCollapsed(n,t),e.api._onDidCollapsedChange.fire({isCollapsed:t}))}isEdgeGroupCollapsed(e){var t;let i=(t=this._edgeGroupService)===null||t===void 0?void 0:t.findPositionOf(e);return i?this._shellManager.isEdgeGroupCollapsed(i):!1}isEdgeGroupPeeking(e){return this._peekingGroups.has(e)}setEdgeGroupPeeking(e,t){this._peekingGroups.has(e)!==t&&(t?this._peekingGroups.add(e):this._peekingGroups.delete(e),e.api._onDidPeekChange.fire({isPeeking:t}))}isEdgeGroupAutoHide(e){var t,i;let n=(t=this._edgeGroupService)===null||t===void 0?void 0:t.isAutoHide(e);if(n!==void 0)return n;let o=(i=this._edgeGroupService)===null||i===void 0?void 0:i.findPositionOf(e);return o===void 0?!1:Jt(this.options.autoHideEdgeGroups,o)}setEdgeGroupAutoHide(e,t){let i=this._edgeGroupService;i?.includes(e)&&(i.setAutoHide(e,t),this._onDidEdgeGroupAutoHideChange.fire(e))}updateDragAndDropState(){for(let e of this.groups)e.model.updateDragAndDropState()}focus(){var e;(e=this.activeGroup)===null||e===void 0||e.focus()}getGroupPanel(e){return this.panels.find(t=>t.id===e)}setActivePanel(e){e.group.model.openPanel(e),this.doSetGroupAndPanelActive(e.group)}activateNext(e={}){if(!e.group){if(!this.activeGroup)return;e.group=this.activeGroup}if(e.includePanel&&e.group&&e.group.activePanel!==e.group.panels[e.group.panels.length-1]){e.group.model.moveToNext({suppressRoll:!0});return}let t=this.activationTarget(e.group,!1);t&&this.doSetGroupAndPanelActive(t)}activatePrevious(e={}){if(!e.group){if(!this.activeGroup)return;e.group=this.activeGroup}if(e.includePanel&&e.group&&e.group.activePanel!==e.group.panels[0]){e.group.model.moveToPrevious({suppressRoll:!0});return}let t=this.activationTarget(e.group,!0);t&&this.doSetGroupAndPanelActive(t)}activationTarget(e,t){let i=this.getGridviewForGroup(e);if(i.element.contains(e.element)){let s=R(e.element),a=(t?i.previous(s):i.next(s)).view;if(i===this.gridview||a!==e)return a}let n=[],o=s=>{It(s)?s.children.forEach(o):n.push(s.view)};o(this.gridview.getView());let r=n.filter(s=>s.api.isVisible);return r[t?r.length-1:0]}toJSON(){var e,t,i,n,o;let r=this.gridview.serialize(),s=this.panels.reduce((c,v)=>(c[v.id]=v.toJSON(),c),{}),a=(e=(t=this._floatingGroupService)===null||t===void 0?void 0:t.serialize())!==null&&e!==void 0?e:[],d=(i=(n=this._popoutWindowService)===null||n===void 0?void 0:n.serialize())!==null&&i!==void 0?i:[],l={grid:r,panels:s,activeGroup:(o=this.activeGroup)===null||o===void 0?void 0:o.id};a.length>0&&(l.floatingGroups=a),d.length>0&&(l.popoutGroups=d);let h=this._serializeEdgeGroups();return h&&(l.edgeGroups=h),l}_serializeEdgeGroups(){var e;if(!(!((e=this._edgeGroupService)===null||e===void 0)&&e.hasAny()))return;let t=this._shellManager.toJSON();for(let[i,n]of this._edgeGroupService.entries()){let o=t[i];if(!o)continue;if(this._edgeGroupService.isAutoReveal(n)&&n.model.isEmpty){delete t[i];continue}o.group=n.toJSON(),this._edgeGroupService.isAutoReveal(n)&&(o.autoReveal=!0);let r=this._edgeGroupService.isAutoHide(n);r!==void 0&&(o.autoHide=r)}return t}fromJSON(e,t){this.mutation("load",()=>this._doFromJSON(e,t))}_doFromJSON(e,t){var i,n;if((i=this._popoutWindowService)===null||i===void 0||i.cancelPendingRestorations(),typeof e!="object"||e===null)throw new Error("dockview: serialized layout must be a non-null object");if(!e.grid||((n=e.grid.root)===null||n===void 0?void 0:n.type)!=="branch"||!Array.isArray(e.grid.root.data))throw new Error("dockview: root must be of type branch");let o=new Map,r=new Map,s=[],a=[],d=()=>{for(let G of a)try{G.dispose()}catch(k){console.error("dockview: failed to dispose a temporary group created for reuseExistingPanels",k)}a.length=0};if(t?.reuseExistingPanels){let G=Object.keys(e.panels),k,I=()=>{let S=this.createGroup(),y=this._groups.get(S.api.id);return this._groups.delete(S.api.id),a.push(O.from(()=>{var E;this.movingLock(()=>{for(let T of S.panels.slice())S.model.removePanel(T)}),y?.disposable.dispose(),(E=this.headerActionsService)===null||E===void 0||E.disposeGroup(S),S.dispose()})),S};try{for(let S of this.panels)if(G.includes(S.api.id)){o.set(S.api.id,S);let y;if(S.api.renderer==="always"&&S.api.isVisible)y=I();else{var l;(l=k)!==null&&l!==void 0||(k=I()),y=k}r.set(S.api.id,y),s.push({panel:S,temporaryGroup:y})}this.movingLock(()=>{s.forEach(({panel:S,temporaryGroup:y})=>{this.moveGroupOrPanel({from:{groupId:S.api.group.api.id,panelId:S.api.id},to:{group:y,position:"center"},keepEmptyGroups:!0})})}),this.clear()}catch(S){throw d(),S}}else this.clear();let{grid:h,panels:c,activeGroup:v}=e;try{var p,g,u,b,_;let G=this.width,k=this.height,I=y=>{let{id:E,locked:T,hideHeader:A,headerPosition:V,views:M,activeView:H}=y;if(typeof E!="string")throw new TypeError("dockview: group id must be of type string");let W=this.createGroup({id:E,locked:T??!1,hideHeader:!!A,headerPosition:V});this._onDidAddGroup.fire(W);let L=[],$=M.filter(U=>c[U]);for(let U of $){let te=o.get(U),ge=r.get(U);if(ge&&te)this.movingLock(()=>{ge.model.removePanel(te)}),L.push(te),te.updateFromStateModel(c[U]);else{let Oe=this._deserializer.fromJSON(c[U],W);L.push(Oe)}}for(let U of L){let te=typeof H=="string"&&H===U.id;o.has(U.api.id)?this.movingLock(()=>{W.model.openPanel(U,{skipSetActive:!te,skipSetGroupActive:!0})}):W.model.openPanel(U,{skipSetActive:!te,skipSetGroupActive:!0})}return y.tabGroups&&y.tabGroups.length>0&&W.model.restoreTabGroups(y.tabGroups),!W.activePanel&&W.panels.length>0&&W.model.openPanel(W.panels[W.panels.length-1],{skipSetGroupActive:!0}),W};this.gridview.deserialize(h,{fromJSON:y=>I(y.data)}),this._layoutFromShell(G,k),e.edgeGroups&&this.deserializeEdgeGroups(e.edgeGroups,c,o,r),this.deserializeFloatingWindows((p=e.floatingGroups)!==null&&p!==void 0?p:[],I);let S=this.deserializePopoutWindows((g=e.popoutGroups)!==null&&g!==void 0?g:[],I);if((u=this._popoutWindowService)===null||u===void 0||u.finishRestoration(S),(b=this._floatingGroupService)===null||b===void 0||b.constrainBounds(),typeof v=="string"){let y=this.getPanel(v);y&&this.doSetGroupAndPanelActive(y)}(_=this._watermarkService)===null||_===void 0||_.update()}catch(G){var w;console.error("dockview: failed to deserialize layout. Reverting changes",G);for(let k of this.groups)for(let I of k.panels.slice())this.removePanel(I,{removeEmptyGroup:!1,skipDispose:!1});for(let k of this.groups){var f;!((f=this._edgeGroupService)===null||f===void 0)&&f.includes(k)||(k.dispose(),this._groups.delete(k.id),this._onDidRemoveGroup.fire(k))}throw(w=this._floatingGroupService)===null||w===void 0||w.disposeAll(),this.clear(),G}finally{d()}this.debouncedUpdateAllPositions(),this._onDidLayoutFromJSON.fire()}deserializeNestedGridview(e,t){let i=this.createNestedGridview(e.orientation),n=[];return i.deserialize(e,{fromJSON:o=>{let r=t(o.data);return n.push(r),r}}),{gridview:i,members:n}}deserializeEdgeGroups(e,t,i,n){let o=ee(this._edgeGroupService,"EdgeGroup","fromJSON edge restoration");if(o){for(let s of["top","bottom","left","right"]){let a=e[s];if(a&&!o.has(s)){var r;let d=a.group,l=(r=d?.id)!==null&&r!==void 0?r:`${s}-group`;this.addEdgeGroup(s,{id:l,autoReveal:a.autoReveal,autoHide:a.autoHide,minimumSize:a.minimumSize,maximumSize:a.maximumSize,collapsedSize:a.collapsedSize})}}for(let[s,a]of o.entries()){let d=e[s],l=d?.group;if(l){let{views:h,activeView:c,locked:v,hideHeader:p}=l;a.locked=v??!1,a.header.hidden=!!p;let g=[];for(let u of h){if(!t[u])continue;let b=i.get(u),_=n.get(u);if(_&&b)this.movingLock(()=>{_.model.removePanel(b)}),g.push(b),b.updateFromStateModel(t[u]);else{let w=this._deserializer.fromJSON(t[u],a);g.push(w)}}for(let u of g){let b=c===u.id;i.has(u.api.id)?this.movingLock(()=>{a.model.openPanel(u,{skipSetActive:!b,skipSetGroupActive:!0})}):a.model.openPanel(u,{skipSetActive:!b,skipSetGroupActive:!0})}l.tabGroups&&l.tabGroups.length>0&&a.model.restoreTabGroups(l.tabGroups),!a.activePanel&&a.panels.length>0&&a.model.openPanel(a.panels[a.panels.length-1],{skipSetGroupActive:!0})}}this._shellManager.fromJSON(e)}}deserializeFloatingWindows(e,t){for(let i of e){let{data:n,grid:o,position:r}=i;if(o){let{gridview:s,members:a}=this.deserializeNestedGridview(o,t);if(a.length===0)continue;this.mountFloatingWindow(s,a[0],a,r,{inDragMode:!1})}else if(n){let s=t(n);this.addFloatingGroup(s,{position:r,width:r.width,height:r.height,skipRemoveGroup:!0,inDragMode:!1})}}}deserializePopoutWindows(e,t){let i=e.length>0?ee(this._popoutWindowService,"PopoutWindow","fromJSON popout restoration"):this._popoutWindowService;return i?e.flatMap((n,o)=>{let{data:r,grid:s,position:a,gridReferenceGroup:d,url:l}=n,h,c=[];if(s){let p=this.deserializeNestedGridview(s,t);if(h=p.gridview,c=p.members,c.length===0)return h.dispose(),[]}let v=s?c[0]:t(r);return i.scheduleRestoration(o*100,()=>this.addPopoutGroup(v,{position:a??void 0,overridePopoutGroup:d?v:void 0,overridePopoutGridview:h,referenceGroup:d?this.getPanel(d):void 0,popoutUrl:l}),()=>{for(let p of c.length>0?c:[v])if(!this.isDisposed&&this._groups.has(p.id)&&p.element.parentElement===null){for(let g of[...p.panels])this.removePanel(g,{removeEmptyGroup:!1});p.dispose(),this._groups.delete(p.id),this._onDidRemoveGroup.fire(p)}})}):[]}clear(){this.mutation("clear",()=>this._doClear())}_doClear(){let e=Array.from(this._groups.values()).map(n=>n.value),t=!!this.activeGroup;for(let n of e){var i;if(!((i=this._edgeGroupService)===null||i===void 0)&&i.includes(n)){let o=[...n.panels];for(let r of o)this.removePanel(r,{removeEmptyGroup:!1});continue}this.removeGroup(n,{skipActive:!0})}t&&this.doSetGroupAndPanelActive(void 0),this.gridview.clear()}closeAllGroups(){this.mutation("remove",()=>{let e=Array.from(this._groups.values()).map(t=>t.value);for(let t of e){if(!this._groups.has(t.id))continue;let i=this.options.noPanelsOverlay==="emptyGroup"&&this.isLastGridGroup(t);i&&t.model.size===0||(t.model.closeAllPanels(),!this.closeEmptyGroups&&!i&&this._groups.has(t.id)&&t.model.size===0&&this.removeGroup(t,{skipActive:!0}))}})}addPanel(e){return this.validateAddPanelPlacement(e),this.mutation("add",()=>this._doAddPanel(e))}validateAddPanelPlacement(e){let t=e?.position;if(!t||!(et(t)||Zt(t)))return;let i=Ee(Ae(t));if(i===void 0)return;let n;if(et(t)){let s=typeof t.referencePanel=="string"?this.getGroupPanel(t.referencePanel):t.referencePanel;n=s?this.findGroup(s):void 0}else{var o;n=typeof t.referenceGroup=="string"?(o=this._groups.get(t.referenceGroup))===null||o===void 0?void 0:o.value:t.referenceGroup}if(!n)return;let r=Pe(t.direction||"within");this.validateTabGroupPlacement(n,!e?.floating&&(n.api.location.type==="edge"||r==="center"),i)}addPanelFromJSON(e,t){if(!e.contentComponent)throw new Error(`dockview: serialized panel ${e.id} has no contentComponent`);return this.validateAddPanelPlacement(t),this.mutation("add",()=>{let i=this._doAddPanel(C(C({},t),{},{id:e.id,component:e.contentComponent,tabComponent:e.tabComponent,title:e.title,renderer:e.renderer,params:e.params,minimumWidth:e.minimumWidth,minimumHeight:e.minimumHeight,maximumWidth:e.maximumWidth,maximumHeight:e.maximumHeight}));return e.pinned&&(this.isPinningActive?this.setPanelPinned(i,!0):i.setPinned(!0)),i})}_doAddPanel(e){if(this.panels.some(h=>h.id===e.id))throw new Error(`dockview: panel with id ${e.id} already exists`);let t;if(e.position&&e.floating)throw new Error("dockview: you can only provide one of: position, floating as arguments to .addPanel(...)");let i={width:e.initialWidth,height:e.initialHeight},n,o=h=>!!e.inactive&&h.model.size>0;if(e.position)if(et(e.position)){let h=typeof e.position.referencePanel=="string"?this.getGroupPanel(e.position.referencePanel):e.position.referencePanel;if(n=Ae(e.position),!h){var r;let c=typeof e.position.referencePanel=="string"?e.position.referencePanel:(r=e.position.referencePanel)===null||r===void 0?void 0:r.id;throw new Error(`dockview: referencePanel '${c}' does not exist`)}t=this.findGroup(h)}else if(Zt(e.position)){var s;if(t=typeof e.position.referenceGroup=="string"?(s=this._groups.get(e.position.referenceGroup))===null||s===void 0?void 0:s.value:e.position.referenceGroup,n=Ae(e.position),!t){var a;let h=typeof e.position.referenceGroup=="string"?e.position.referenceGroup:(a=e.position.referenceGroup)===null||a===void 0?void 0:a.id;throw new Error(`dockview: referenceGroup '${h}' does not exist`)}}else{let h=this.orthogonalize(Vt(e.position.direction)),c=this.createPanel(e,h);return h.model.openPanel(c,{skipSetActive:o(h),skipSetGroupActive:e.inactive,at:n}),e.inactive||this.doSetGroupAndPanelActive(h),h.api.setSize({height:i?.height,width:i?.width}),c}else t=this.activeGroup;let d;if(t){var l;let h=Pe(((l=e.position)===null||l===void 0?void 0:l.direction)||"within"),c=!e.floating&&(t.api.location.type==="edge"||h==="center");if(e.floating){let v=this.createGroup();this._onDidAddGroup.fire(v);let p=typeof e.floating=="object"&&e.floating!==null?e.floating:{};this.addFloatingGroup(v,C(C({},p),{},{inDragMode:!1,skipRemoveGroup:!0,skipActiveGroup:!0})),d=this.createPanel(e,v),v.model.openPanel(d,{skipSetActive:o(v),skipSetGroupActive:e.inactive,at:n})}else if(c)d=this.createPanel(e,t),t.model.openPanel(d,{skipSetActive:o(t),skipSetGroupActive:e.inactive,at:n}),t.api.setSize({width:i?.width,height:i?.height}),e.inactive||this.doSetGroupAndPanelActive(t);else{let v=this.getGridviewForGroup(t),p=R(t.element),g=Q(v.orientation,p,h),u=this.createGroupAtLocation(g,this.orientationAtLocation(g,v)==="VERTICAL"?i?.height:i?.width,void 0,v);d=this.createPanel(e,u),u.model.openPanel(d,{skipSetActive:o(u),skipSetGroupActive:e.inactive,at:n}),e.inactive||this.doSetGroupAndPanelActive(u)}}else if(e.floating){let h=this.createGroup();this._onDidAddGroup.fire(h);let c=typeof e.floating=="object"&&e.floating!==null?e.floating:{};this.addFloatingGroup(h,C(C({},c),{},{inDragMode:!1,skipRemoveGroup:!0,skipActiveGroup:!0})),d=this.createPanel(e,h),h.model.openPanel(d,{skipSetActive:o(h),skipSetGroupActive:e.inactive,at:n})}else{let h=this.createGroupAtLocation([0],this.gridview.orientation==="VERTICAL"?i?.height:i?.width);d=this.createPanel(e,h),h.model.openPanel(d,{skipSetActive:o(h),skipSetGroupActive:e.inactive,at:n}),e.inactive||this.doSetGroupAndPanelActive(h)}return d}removePanel(e,t){this.mutation("remove",()=>{var i;return this._doRemovePanel(e,{removeEmptyGroup:(i=t?.removeEmptyGroup)!==null&&i!==void 0?i:this.closeEmptyGroups,skipDispose:t?.skipDispose,skipSetActiveGroup:t?.skipSetActiveGroup})})}_doRemovePanel(e,t){let i=e.group;if(!i)throw new Error(`dockview: cannot remove panel ${e.id}. it's missing a group.`);i.model.removePanel(e,{skipSetActiveGroup:t.skipSetActiveGroup}),t.skipDispose||(e.group.model.renderContainer.detatch(e),e.dispose()),i.size===0&&t.removeEmptyGroup&&this.removeGroup(i,{skipActive:t.skipSetActiveGroup})}createWatermarkComponent(){return this.options.createWatermarkComponent?this.options.createWatermarkComponent():new Wr}addGroup(e){return this.mutation("add",()=>this._doAddGroup(e))}serializeGroup(e){let t={};for(let i of e.panels)t[i.id]=i.toJSON();return{group:e.model.toJSON(),panels:t}}addGroupFromJSON(e,t){return this.validateSerializedGroup(e),this.mutation("add",()=>this._doAddGroupFromJSON(e,t))}validateSerializedGroup(e){let t=e?.group;if(typeof t?.id!="string")throw new TypeError("dockview: group id must be of type string");if(!Array.isArray(t.views))throw new TypeError(`dockview: serialized group ${t.id} has no views`);for(let n of t.views){var i;if(!(!((i=e.panels)===null||i===void 0)&&i[n]))throw new Error(`dockview: serialized group ${t.id} is missing panel state for ${n}`);if(this.panels.some(o=>o.id===n))throw new Error(`dockview: panel with id ${n} already exists`)}}_doAddGroupFromJSON(e,t){var i;let{id:n,locked:o,hideHeader:r,headerPosition:s,constraints:a,activeView:d,tabGroups:l}=e.group;if(t&&((i=t.direction)!==null&&i!==void 0?i:"within")==="within"){let p=this.resolveReferenceGroup(t);if(p)return this.mergeGroupFromJSON(e,p,t)}let h={id:n,locked:o??!1,hideHeader:!!r,headerPosition:s,constraints:a,initialWidth:t?.initialWidth,initialHeight:t?.initialHeight,skipSetActive:!0},c=this.addEmptyGroupAt(h,t),v;try{v=this.deserializePanels(e,c)}catch(p){throw this.doRemoveGroup(c,{skipActive:!0}),p}for(let p of v)c.model.openPanel(p,{skipSetActive:p.id!==d,skipSetGroupActive:!0});return l&&l.length>0&&c.model.restoreTabGroups(l),!c.activePanel&&c.panels.length>0&&c.model.openPanel(c.panels[c.panels.length-1],{skipSetGroupActive:!0}),t?.skipSetActive||this.doSetGroupAndPanelActive(c),c}addEmptyGroupAt(e,t){if(t!==void 0&&(tt(t)||it(t)||typeof t.direction=="string"))return this._doAddGroup(C(C({},t),e));let i=this.createGroup(e);return this.doAddGroup(i),i}deserializePanels(e,t){let i=[];try{for(let n of e.group.views)i.push(this._deserializer.fromJSON(e.panels[n],t))}catch(n){for(let o of i)o.dispose();throw n}return i}resolveReferenceGroup(e){if(tt(e)){let t=typeof e.referencePanel=="string"?e.referencePanel:e.referencePanel.id,i=this.getGroupPanel(t);if(!i)throw new Error(`dockview: reference panel ${t} does not exist`);return i.group}if(it(e)){let t=typeof e.referenceGroup=="string"?e.referenceGroup:e.referenceGroup.id,i=this.getPanel(t);if(!i)throw new Error(`dockview: reference group ${t} does not exist`);return i}}mergeGroupFromJSON(e,t,i){let{activeView:n}=e.group,o=i.index,r=this.deserializePanels(e,t),s=o;for(let a of r)s=t.model.openPanel(a,{index:s,skipSetActive:a.id!==n,skipSetGroupActive:!0})+1;return i.skipSetActive||this.doSetGroupAndPanelActive(t),t}_doAddGroup(e){if(e){let o;if(tt(e)){var t;let c=typeof e.referencePanel=="string"?this.panels.find(p=>p.id===e.referencePanel):e.referencePanel,v=typeof e.referencePanel=="string"?e.referencePanel:(t=e.referencePanel)===null||t===void 0?void 0:t.id;if(!c)throw new Error(`dockview: reference panel ${v} does not exist`);if(o=this.findGroup(c),!o)throw new Error(`dockview: reference group for reference panel ${v} does not exist`)}else if(it(e)){var i;if(o=typeof e.referenceGroup=="string"?(i=this._groups.get(e.referenceGroup))===null||i===void 0?void 0:i.value:e.referenceGroup,!o){var n;let c=typeof e.referenceGroup=="string"?e.referenceGroup:(n=e.referenceGroup)===null||n===void 0?void 0:n.id;throw new Error(`dockview: reference group ${c} does not exist`)}}else{let c=this.orthogonalize(Vt(e.direction),e);return e.skipSetActive||this.doSetGroupAndPanelActive(c),c}let r=Pe(e.direction||"within");if(o.api.location.type==="edge")throw new Error(`dockview: cannot add a group relative to edge group ${o.id}; edge groups cannot be split`);let s=this.getGridviewForGroup(o),a=R(o.element),d=Q(s.orientation,a,r),l=this.orientationAtLocation(d,s)==="VERTICAL"?e.initialHeight:e.initialWidth,h=this.createGroupAtLocation(d,l,e,s);return e.skipSetActive||this.doSetGroupAndPanelActive(h),h}else{let o=this.createGroup(e);return this.doAddGroup(o),this.doSetGroupAndPanelActive(o),o}}removeGroup(e,t){this.mutation("remove",()=>this.doRemoveGroup(e,t))}detachFromNestedWindow(e){var t,i;let n=(t=this._floatingGroupService)===null||t===void 0?void 0:t.findByGroup(e);if(n){let r=this.nestedWindowMembers(e);return r.length<=1?!1:(n.gridview.remove(e),n.group===e&&n.setAnchorGroup(r.find(s=>s!==e)),!0)}let o=(i=this._popoutWindowService)===null||i===void 0?void 0:i.findByGroup(e);if(o){let r=this.nestedWindowMembers(e);return r.length<=1?!1:(o.gridview.remove(e),o.popoutGroup===e&&o.setAnchorGroup(r.find(s=>s!==e)),!0)}return!1}disposeGroupRecord(e){e.dispose(),this._groups.delete(e.id),this._onDidRemoveGroup.fire(e)}activateFallbackGroupIfRemoved(e,t){if(!t&&this._activeGroup===e){let i=Array.from(this._groups.values());this.doSetGroupAndPanelActive(i.length>0?i[0].value:void 0)}}doRemoveGroup(e,t){var i;if(!((i=this._edgeGroupService)===null||i===void 0)&&i.includes(e))return e;let n=[...e.panels];if(!t?.skipDispose)for(let h of n){var o;this.removePanel(h,{removeEmptyGroup:!1,skipDispose:(o=t?.skipDispose)!==null&&o!==void 0?o:!1})}let r=this.activePanel;if(e.api.location.type==="floating"){var s;let h=(s=this._floatingGroupService)===null||s===void 0?void 0:s.findByGroup(e);if(!h)throw new Error("dockview: failed to find floating group");return this.detachFromNestedWindow(e)?(t?.skipDispose?e.model.location={type:"grid"}:this.disposeGroupRecord(e),this.activateFallbackGroupIfRemoved(e,t?.skipActive),e):(t?.skipDispose||this.disposeGroupRecord(e),h.dispose(),this.activateFallbackGroupIfRemoved(e,t?.skipActive),e)}if(e.api.location.type==="popout"){var a,d;let h=(a=this._popoutWindowService)===null||a===void 0?void 0:a.findByGroup(e);if(!h)throw new Error("dockview: failed to find popout group");if(this.detachFromNestedWindow(e))return t?.skipDispose?e.model.location={type:"grid"}:this.disposeGroupRecord(e),this.activateFallbackGroupIfRemoved(e,t?.skipActive),e;if(!t?.skipDispose){if(!t?.skipPopoutAssociated){let v=h.referenceGroup?this.getPanel(h.referenceGroup):void 0;v?.panels.length===0&&(this.closeEmptyGroups||!v.api.isVisible)&&this.removeGroup(v)}h.popoutGroup.dispose(),this._groups.delete(e.id),this._onDidRemoveGroup.fire(e)}(d=this._popoutWindowService)===null||d===void 0||d.remove(h);let c=h.disposable.dispose();return!t?.skipPopoutReturn&&c&&(this.doAddGroup(c,[0]),this.doSetGroupAndPanelActive(c)),this.activateFallbackGroupIfRemoved(e,t?.skipActive),h.popoutGroup}if(!this.gridview.element.contains(e.element)){if(!t?.skipDispose){let h=this._groups.get(e.id);h?.disposable.dispose(),this.disposeGroupRecord(e)}return this.activateFallbackGroupIfRemoved(e,t?.skipActive),e}let l=super.doRemoveGroup(e,t);return t?.skipActive||this.activePanel!==r&&this.fireActivePanelChange(this.activePanel),l}debouncedUpdateAllPositions(){this._updatePositionsFrameId!==void 0&&cancelAnimationFrame(this._updatePositionsFrameId),this._updatePositionsFrameId=requestAnimationFrame(()=>{var e,t;this._updatePositionsFrameId=void 0,this.overlayRenderContainer.updateAllPositions();for(let i of(e=(t=this._popoutWindowService)===null||t===void 0?void 0:t.entries)!==null&&e!==void 0?e:[])i.overlayRenderContainer.updateAllPositions()})}movingLock(e){let t=this._moving;try{return this._moving=!0,e()}finally{this._moving=t}}mutation(e,t){let i=this.openMutation(e);this._syncMutationDepth++;try{return t()}finally{this._syncMutationDepth--,this._syncMutationDepth===0&&this.releaseDisposedActiveGroup(),i()}}mutationAsync(e,t){var i=this;return Si(function*(){let n=i.openMutation(e);try{return yield t()}finally{n()}})()}openMutation(e){let t=this._origin;return this._mutationDepth===0&&this._onWillMutateLayout.fire({kind:e,origin:t}),this._mutationDepth++,()=>{this._mutationDepth--,this._mutationDepth===0&&(this.releaseDisposedActiveGroup(),this.flushLocationChanges(),this._onDidMutateLayout.fire({kind:e,origin:t}))}}releaseDisposedActiveGroup(){var e;!this.isDisposed&&(!((e=this._activeGroup)===null||e===void 0)&&e.model.isDisposed)&&this.activateFallbackGroupIfRemoved(this._activeGroup)}deferLocationChange(e,t){if(this._mutationDepth===0){t();return}this._pendingLocationChanges.set(e,t)}flushLocationChanges(){if(this._pendingLocationChanges.size===0)return;let e=Array.from(this._pendingLocationChanges.values());this._pendingLocationChanges.clear();for(let t of e)t()}currentOrigin(){return this._origin}withOrigin(e,t){if(this._originDepth>0||this._mutationDepth>0)return t();let i=this._origin;this._origin=e,this._originDepth++;try{return t()}finally{this._originDepth--,this._origin=i}}fireActivePanelChange(e){this._onDidActivePanelChange.fire({panel:e,origin:this._origin})}fireDidMovePanel(e,t){this._onDidMovePanel.fire({panel:e,from:t,to:e.group,at:e.group.model.tabStripTargetOf(e.id)})}moveGroupOrPanel(e){let t=Ee(e.to.at);t!==void 0&&this.validateTabGroupPlacement(e.to.group,!e.to.position||e.to.position==="center",t),this.mutation("move",()=>this._doMoveGroupOrPanel(e))}validateTabGroupPlacement(e,t,i){let n=typeof i=="string"?i:i.id;if(!t)throw new Error("dockview: a tab group can only be given when placing a panel within a group");if(!e.model.getTabGroups().some(o=>o.id===n))throw new Error(`dockview: tab group ${n} does not exist in group ${e.id}`)}movePanelIntoGroup(e,t,i){let n=e.to.group,o=Ae(e.to);if(t===n){let a=t.panels.find(d=>d.id===i);if(!a)throw new Error(`dockview: No panel with id ${i}`);this.movingLock(()=>t.model.movePanel(a,{at:o,skipSetActive:e.skipSetActive})),e.skipSetActive||this.doSetGroupAndPanelActive(n),this.fireDidMovePanel(a,t);return}let r=this.movingLock(()=>t.model.removePanel(i,{skipSetActive:!1,skipSetActiveGroup:!0}));if(!r)throw new Error(`dockview: No panel with id ${i}`);!this.keepEmptyGroups(e)&&t.model.size===0&&this.doRemoveGroup(t,{skipActive:!0});let s=n.model.size===0;this.movingLock(()=>{var a;return n.model.openPanel(r,{at:o,skipSetActive:((a=e.skipSetActive)!==null&&a!==void 0?a:!1)&&!s,skipSetGroupActive:!0})}),e.skipSetActive||this.doSetGroupAndPanelActive(n),this.fireDidMovePanel(r,t)}_doMoveGroupOrPanel(e){var t,i;let n=e.to.group,o=e.from.groupId,r=e.from.panelId,s=e.to.position,a=(t=e.to.index)!==null&&t!==void 0?t:jt(e.to.at),d=o?(i=this._groups.get(o))===null||i===void 0?void 0:i.value:void 0;if(!d)throw new Error(`dockview: Failed to find group id ${o}`);if(r===void 0){e.from.tabGroupId?this.moveTabGroupToGroup({sourceGroup:d,tabGroupId:e.from.tabGroupId,destinationGroup:n,destinationTarget:s,destinationIndex:a,skipSetActive:e.skipSetActive,keepEmptyGroups:e.keepEmptyGroups}):this.moveGroup({from:{group:d},to:{group:n,position:s},skipSetActive:e.skipSetActive});return}if(!s||s==="center")this.movePanelIntoGroup(e,d,r);else{let h=this.getGridviewForGroup(n),c=R(n.element),v=Q(h.orientation,c,s);if(d.size<2&&!this.keepEmptyGroups(e)){if(d===n)return;let[p,g]=ae(v);if(d.api.location.type==="grid"&&h===this.gridview){let[w,f]=ae(R(d.element));if((this.options.dropSizing!=="distribute"||d===n)&&kt(w,p)){this.gridview.moveView(w,f,g),this.fireDidMovePanel(this.getGroupPanel(r),d);return}}if(d.api.location.type==="popout"&&this.nestedWindowMembers(d).length<=1){var l;let w=(l=this._popoutWindowService)===null||l===void 0?void 0:l.findByGroup(d);if(!w)return;let f=this.movingLock(()=>w.popoutGroup.model.removePanel(w.popoutGroup.panels[0],{skipSetActive:!0,skipSetActiveGroup:!0}));this.doRemoveGroup(d,{skipActive:!0});let G=Q(h.orientation,R(n.element),s),k=this.createGroupAtLocation(G,this.sizingForDrop(R(n.element)),void 0,h);this.movingLock(()=>k.model.openPanel(f,{skipSetActive:!0})),this.doSetGroupAndPanelActive(k),this.fireDidMovePanel(this.getGroupPanel(r),d);return}if(d.api.location.type==="edge"){let w=this.movingLock(()=>d.model.removePanel(r,{skipSetActive:!1,skipSetActiveGroup:!0}));if(!w)throw new Error(`dockview: No panel with id ${r}`);let f=this.createGroupAtLocation(v,this.sizingForDrop(c),void 0,h);this.movingLock(()=>f.model.openPanel(w,{skipSetGroupActive:!0})),this.doSetGroupAndPanelActive(f),this.fireDidMovePanel(w,d);return}let u=this.movingLock(()=>this.doRemoveGroup(d,{skipActive:!0,skipDispose:!0})),b=R(n.element),_=Q(h.orientation,b,s);this.movingLock(()=>this.doAddGroup(u,_,this.sizingForDrop(b),h)),this.setGroupLocationForRoot(u,h),this.doSetGroupAndPanelActive(u),this.fireDidMovePanel(this.getGroupPanel(r),d)}else{let p=this.movingLock(()=>d.model.removePanel(r,{skipSetActive:!1,skipSetActiveGroup:!0}));if(!p)throw new Error(`dockview: No panel with id ${r}`);let g=Q(h.orientation,c,s),u=this.createGroupAtLocation(g,this.sizingForDrop(c),void 0,h);this.movingLock(()=>u.model.openPanel(p,{skipSetGroupActive:!0})),this.doSetGroupAndPanelActive(u),this.fireDidMovePanel(p,d)}}}moveTabGroupToGroup(e){let{sourceGroup:t,tabGroupId:i,destinationGroup:n,destinationTarget:o,destinationIndex:r}=e,s=t.model.getTabGroups().find(b=>b.id===i);if(!s||s.panelIds.length===0)return;let a=s.label,d=s.color,l=s.collapsed,h=s.componentParams,c=[...s.panelIds],v=o&&o!=="center"?R(n.element):void 0,p=this.movingLock(()=>c.map(b=>t.model.removePanel(b,{skipSetActive:!1,skipSetActiveGroup:!0})).filter(b=>b!==void 0));if(p.length===0)return;let g=b=>{this.movingLock(()=>{let f=r;for(let G of p)f=b.model.openPanel(G,{index:f,skipSetActive:!0,skipSetGroupActive:!0})+1});let _=b.model.getTabGroups().some(f=>f.id===i),w=b.model.createTabGroup({id:_?void 0:i,label:a,color:d,collapsed:l,componentParams:h});for(let f of p)b.model.addPanelToTabGroup(w.id,f.id);e.skipSetActive||this.doSetGroupAndPanelActive(b);for(let f of p)this.fireDidMovePanel(f,t)},u;if(!o||o==="center"||!v)u=n;else{let b=this.getGridviewForGroup(n),_=Q(b.orientation,v,o);u=this.createGroupAtLocation(_,this.sizingForDrop(v),void 0,b)}!this.keepEmptyGroups(e)&&t.model.size===0&&t!==u&&this.doRemoveGroup(t,{skipActive:!0}),g(u)}moveGroup(e){this.mutation("move",()=>this._doMoveGroup(e))}maximizeGroup(e){this.mutation("maximize",()=>super.maximizeGroup(e))}exitMaximizedGroup(){this.mutation("maximize",()=>super.exitMaximizedGroup())}_doMoveGroup(e){var t;let i=e.from.group,n=e.to.group,o=e.to.position;if(i===n)return;let r=i,s;if(o==="center"){let h=i.activePanel,c=i.model.getTabGroups().map(p=>({label:p.label,color:p.color,collapsed:p.collapsed,componentParams:p.componentParams,panelIds:[...p.panelIds]})),v=this.movingLock(()=>[...i.panels].map(p=>i.model.removePanel(p.id,{skipSetActive:!0})));i?.model.size===0&&this.doRemoveGroup(i,{skipActive:!0}),this.movingLock(()=>{for(let p of v)n.model.openPanel(p,{skipSetActive:p!==h,skipSetGroupActive:!0})}),s=v;for(let p of c){let g=n.model.createTabGroup({label:p.label,color:p.color,collapsed:p.collapsed,componentParams:p.componentParams});for(let u of p.panelIds)n.model.addPanelToTabGroup(g.id,u)}e.skipSetActive!==!0?this.doSetGroupAndPanelActive(n):this.activePanel||this.doSetGroupAndPanelActive(n)}else{let h=(()=>{if(i.api.location.type==="edge"||n.api.location.type==="edge")return!1;let c=this.getGridviewForGroup(i);if(c!==this.getGridviewForGroup(n))return!1;let v,p;try{v=R(i.element),p=R(n.element)}catch{return!1}return v.length===0||p.length===0?!1:kt(ae(v)[0],ae(p)[0])&&Et(c.orientation,p)===Xe(o)})();if(i.api.location.type==="edge"){let c=i.activePanel,v=i.model.getTabGroups().map(g=>({label:g.label,color:g.color,collapsed:g.collapsed,componentParams:g.componentParams,panelIds:[...g.panelIds]})),p=this.movingLock(()=>[...i.panels].map(g=>i.model.removePanel(g.id,{skipSetActive:!0})));r=this.createGroup(),this._onDidAddGroup.fire(r),this.movingLock(()=>{for(let g of p)r.model.openPanel(g,{skipSetActive:g!==c,skipSetGroupActive:!0})});for(let g of v){let u=r.model.createTabGroup({label:g.label,color:g.color,collapsed:g.collapsed,componentParams:g.componentParams});for(let b of g.panelIds)r.model.addPanelToTabGroup(u.id,b)}}else switch(i.api.location.type){case"grid":this.gridview.removeView(R(i.element));break;case"floating":{var a;let c=(a=this._floatingGroupService)===null||a===void 0?void 0:a.findByGroup(i);if(!c)throw new Error("dockview: failed to find floating group");this.detachFromNestedWindow(i)||c.dispose();break}case"popout":{var d,l;let c=(d=this._popoutWindowService)===null||d===void 0?void 0:d.findByGroup(i);if(!c)throw new Error("dockview: failed to find popout group");if(this.detachFromNestedWindow(i))break;if((l=this._popoutWindowService)===null||l===void 0||l.remove(c),c.referenceGroup){let v=this.getPanel(c.referenceGroup);v&&!v.api.isVisible&&this.doRemoveGroup(v,{skipActive:!0})}c.window.dispose();break}}if(n.api.location.type==="grid"||n.api.location.type==="floating"||n.api.location.type==="popout"){let c=this.getGridviewForGroup(n),v=R(n.element),p=Q(c.orientation,v,o),g;h&&this.options.dropSizing!=="distribute"?g=Xe(o)==="HORIZONTAL"?i.api.width:i.api.height:g=this.sizingForDrop(v),c.addView(r,g,p),this.setGroupLocationForRoot(r,c)}}if(((t=s)!==null&&t!==void 0?t:r.panels).forEach(h=>{this.fireDidMovePanel(h,i)}),this.debouncedUpdateAllPositions(),e.skipSetActive===!1){let h=n??i;this.doSetGroupAndPanelActive(h)}else r!==i&&e.skipSetActive!==!0&&this.doSetGroupAndPanelActive(r)}doSetGroupActive(e){var t;super.doSetGroupActive(e);let i=this.activePanel;!this._moving&&i!==((t=this._onDidActivePanelChange.value)===null||t===void 0?void 0:t.panel)&&this.fireActivePanelChange(i)}doSetGroupAndPanelActive(e){var t;super.doSetGroupActive(e);let i=this.activePanel;e&&this.hasMaximizedGroup()&&!this.isMaximizedGroup(e)&&this.exitMaximizedGroup(),!this._moving&&i!==((t=this._onDidActivePanelChange.value)===null||t===void 0?void 0:t.panel)&&this.fireActivePanelChange(i)}getNextGroupId(){let e=this.options.groupIdGenerator;if(!e){let t=this.nextGroupId.next();for(;this._groups.has(t);)t=this.nextGroupId.next();return t}for(let t=0;t<Ln;t++){let i=e();if(typeof i!="string"||i.length===0)throw new TypeError("dockview: groupIdGenerator must return a non-empty string");if(!this._groups.has(i))return i}throw new Error(`dockview: groupIdGenerator returned an id already in use ${Ln} times in a row`)}createGroup(e){var t;(t=e)!==null&&t!==void 0||(e={});let i=e?.id;i&&this._groups.has(e.id)&&(console.warn(`dockview: Duplicate group id ${e?.id}. reassigning group id to avoid errors`),i=void 0),i||(i=this.getNextGroupId());let n=new Ne(this,i,e);if(n.init({params:{},accessor:this}),!this._groups.has(n.id)){let o=new P(n.model.onTabDragStart(r=>{var s;(s=this._advancedDnDService)===null||s===void 0||s.dispatchWillDragPanel(r)}),n.model.onGroupDragStart(r=>{var s;(s=this._advancedDnDService)===null||s===void 0||s.dispatchWillDragGroup(r)}),n.model.onMove(r=>{let{groupId:s,itemId:a,target:d,tabGroupId:l,at:h}=r;this.moveGroupOrPanel({from:{groupId:s,panelId:a,tabGroupId:l},to:{group:n,position:d,at:h}})}),n.model.onDidDrop(r=>{this._onDidDrop.fire(r)}),n.model.onWillDrop(r=>{var s;(s=this._advancedDnDService)===null||s===void 0||s.dispatchWillDrop(r)}),n.model.onWillShowOverlay(r=>{var s;if(this.options.disableDnd){r.preventDefault();return}(s=this._advancedDnDService)===null||s===void 0||s.dispatchWillShowOverlay(r)}),n.model.onUnhandledDragOver(r=>{this._onUnhandledDragOver.fire(r)}),n.model.onDidAddPanel(r=>{this._moving||this._onDidAddPanel.fire(r.panel)}),n.model.onDidRemovePanel(r=>{this._moving||this._onDidRemovePanel.fire(r.panel)}),n.model.onDidActivePanelChange(r=>{var s;this._moving||r.panel===this.activePanel&&((s=this._onDidActivePanelChange.value)===null||s===void 0?void 0:s.panel)!==r.panel&&this.fireActivePanelChange(r.panel)}),n.model.onDidPanelTitleChange(()=>{this._bufferOnDidLayoutChange.fire("panelTitle")}),n.model.onDidPanelParametersChange(()=>{this._bufferOnDidLayoutChange.fire("panelParameters")}));this._groups.set(n.id,{value:n,disposable:o})}return n.initialize(),n}createPanel(e,t){var i,n,o;let r=e.component,s=(i=e.tabComponent)!==null&&i!==void 0?i:this.options.defaultTabComponent,a=new dn(this,e.id,r,s),d=new be(e.id,r,s,this,this._api,t,a,{renderer:e.renderer,minimumWidth:e.minimumWidth,minimumHeight:e.minimumHeight,maximumWidth:e.maximumWidth,maximumHeight:e.maximumHeight});return d.init({title:(n=e.title)!==null&&n!==void 0?n:e.id,params:(o=e?.params)!==null&&o!==void 0?o:{}}),d}sizingForDrop(e){return this.options.dropSizing==="distribute"?Y.Distribute:Y.Split(e.length===0?0:e[e.length-1])}createGroupAtLocation(e,t,i,n=this.gridview){let o=this.createGroup(i);return this.doAddGroup(o,e,t,n),this.setGroupLocationForRoot(o,n),o}setGroupLocationForRoot(e,t){var i;let n=(i=this._popoutWindowService)===null||i===void 0?void 0:i.entries.find(o=>o.gridview===t);if(n){e.model.renderContainer!==n.overlayRenderContainer&&(e.model.renderContainer=n.overlayRenderContainer),e.model.dropTargetContainer=n.dropTargetContainer,e.model.location={type:"popout",getWindow:n.getWindow,popoutUrl:n.popoutUrl};return}e.model.renderContainer!==this.overlayRenderContainer&&(e.model.renderContainer=this.overlayRenderContainer),e.model.dropTargetContainer=this.rootDropTargetContainer,e.model.location=t===this.gridview?{type:"grid"}:{type:"floating"}}getGridviewForGroup(e){var t,i;let n=(t=this._floatingGroupService)===null||t===void 0?void 0:t.findByGroup(e);if(n)return n.gridview;let o=(i=this._popoutWindowService)===null||i===void 0?void 0:i.findByGroup(e);return o?o.gridview:this.gridview}nestedWindowMembers(e){let t=this.getGridviewForGroup(e);return t===this.gridview?[]:this.groups.filter(i=>t.element.contains(i.element))}findGroup(e){var t;return(t=Array.from(this._groups.values()).find(i=>i.value.model.containsPanel(e)))===null||t===void 0?void 0:t.value}orientationAtLocation(e,t=this.gridview){let i=t.orientation;return e.length%2==1?i:le(i)}updateTheme(){var e,t,i,n,o,r;let s=(e=this._options.theme)!==null&&e!==void 0?e:an;(t=this._shellThemeClassnames)===null||t===void 0||t.setClassNames(s.className);let a=(i=s.gap)!==null&&i!==void 0?i:0;this.gridview.margin=a;for(let c of this.nestedGridviews())c.margin=a;if((n=this._shellManager)===null||n===void 0||n.updateTheme(a,(o=s.edgeGroupCollapsedSize)!==null&&o!==void 0?o:35),s.dndOverlayBorder===void 0){var d;this.element.style.removeProperty("--dv-drag-over-border"),(d=this._shellManager)===null||d===void 0||d.element.style.removeProperty("--dv-drag-over-border")}else{var l;this.element.style.setProperty("--dv-drag-over-border",s.dndOverlayBorder),(l=this._shellManager)===null||l===void 0||l.element.style.setProperty("--dv-drag-over-border",s.dndOverlayBorder)}s.dndOverlayMounting==="absolute"?this.rootDropTargetContainer.disabled=!1:this.rootDropTargetContainer.disabled=!0;let h=((r=s.tabGroupIndicator)!==null&&r!==void 0?r:"wrap")==="none";x(this.element,"dv-tab-group-indicator-none",h),this._shellManager&&x(this._shellManager.element,"dv-tab-group-indicator-none",h);for(let c of this.groups)c.model.updateTabGroups()}},$n=class extends Rt{get orientation(){return this.gridview.orientation}set orientation(e){this.gridview.orientation=e}get options(){return this._options}get deserializer(){return this._deserializer}set deserializer(e){this._deserializer=e}constructor(e,t){var i;super(e,{proportionalLayout:(i=t.proportionalLayout)!==null&&i!==void 0?i:!0,orientation:t.orientation,styles:t.hideBorders?{separatorBorder:"transparent"}:void 0,disableAutoResizing:t.disableAutoResizing,className:t.className}),this._onDidLayoutfromJSON=new m,this.onDidLayoutFromJSON=this._onDidLayoutfromJSON.event,this._onDidRemoveGroup=new m,this.onDidRemoveGroup=this._onDidRemoveGroup.event,this._onDidAddGroup=new m,this.onDidAddGroup=this._onDidAddGroup.event,this._onDidActiveGroupChange=new m,this.onDidActiveGroupChange=this._onDidActiveGroupChange.event,this._options=t,this.addDisposables(this._onDidAddGroup,this._onDidRemoveGroup,this._onDidActiveGroupChange,this.onDidAdd(n=>{this._onDidAddGroup.fire(n)}),this.onDidRemove(n=>{this._onDidRemoveGroup.fire(n)}),this.onDidActiveChange(n=>{this._onDidActiveGroupChange.fire(n)})),this.layoutFromElement()}updateOptions(e){super.updateOptions(e);let t=typeof e.orientation=="string"&&this.gridview.orientation!==e.orientation;this._options=C(C({},this.options),e),t&&(this.gridview.orientation=e.orientation),this.layout(this.gridview.width,this.gridview.height,!0)}removePanel(e){this.removeGroup(e)}toJSON(){var e;return{grid:this.gridview.serialize(),activePanel:(e=this.activeGroup)===null||e===void 0?void 0:e.id}}setVisible(e,t){this.gridview.setViewVisible(R(e.element),t)}setActive(e){this._groups.forEach((t,i)=>{t.value.setActive(e===t.value)})}focus(){var e;(e=this.activeGroup)===null||e===void 0||e.focus()}fromJSON(e){this.clear();let{grid:t,activePanel:i}=e;try{let n=[],o=this.width,r=this.height;if(this.gridview.deserialize(t,{fromJSON:s=>{let{data:a}=s,d=this.options.createComponent({id:a.id,name:a.component});return n.push(()=>d.init({params:a.params,minimumWidth:a.minimumWidth,maximumWidth:a.maximumWidth,minimumHeight:a.minimumHeight,maximumHeight:a.maximumHeight,priority:a.priority,snap:!!a.snap,accessor:this,isVisible:s.visible})),this._onDidAddGroup.fire(d),this.registerPanel(d),d}}),this.layout(o,r,!0),n.forEach(s=>s()),typeof i=="string"){let s=this.getPanel(i);s&&this.doSetGroupActive(s)}}catch(n){for(let o of this.groups)o.dispose(),this._groups.delete(o.id),this._onDidRemoveGroup.fire(o);throw this.clear(),n}this._onDidLayoutfromJSON.fire()}clear(){let e=this.activeGroup,t=Array.from(this._groups.values());for(let i of t)i.disposable.dispose(),this.doRemoveGroup(i.value,{skipActive:!0});e&&this.doSetGroupActive(void 0),this.gridview.clear()}movePanel(e,t){var i;let n=(i=this._groups.get(t.reference))===null||i===void 0?void 0:i.value;if(!n)throw new Error(`reference group ${t.reference} does not exist`);let o=Pe(t.direction);if(o==="center")throw new Error(`${o} not supported as an option`);let r=R(n.element),s=Q(this.gridview.orientation,r,o),a=this.gridview.remove(e);this.doAddGroup(a,s,t.size)}addPanel(e){var t,i,n;let o=(t=e.location)!==null&&t!==void 0?t:[0];if(!((i=e.position)===null||i===void 0)&&i.referencePanel){var r;let a=(r=this._groups.get(e.position.referencePanel))===null||r===void 0?void 0:r.value;if(!a)throw new Error(`reference group ${e.position.referencePanel} does not exist`);let d=Pe(e.position.direction);if(d==="center")throw new Error(`${d} not supported as an option`);{let l=R(a.element);o=Q(this.gridview.orientation,l,d)}}let s=this.options.createComponent({id:e.id,name:e.component});return s.init({params:(n=e.params)!==null&&n!==void 0?n:{},minimumWidth:e.minimumWidth,maximumWidth:e.maximumWidth,minimumHeight:e.minimumHeight,maximumHeight:e.maximumHeight,priority:e.priority,snap:!!e.snap,accessor:this,isVisible:!0}),this.doAddGroup(s,o,e.size),this.registerPanel(s),this.doSetGroupActive(s),s}registerPanel(e){let t=new P(e.api.onDidFocusChange(i=>{i.isFocused&&this._groups.forEach(n=>{let o=n.value;o.setActive(o===e)})}));this._groups.set(e.id,{value:e,disposable:t})}moveGroup(e,t,i){let n=this.getPanel(t);if(!n)throw new Error("invalid operation");let o=R(e.element),[r,s]=ae(Q(this.gridview.orientation,o,i)),[a,d]=ae(R(n.element));if(kt(a,r)){this.gridview.moveView(a,d,s);return}let l=this.doRemoveGroup(n,{skipActive:!0,skipDispose:!0}),h=R(e.element),c=Q(this.gridview.orientation,h,i);this.doAddGroup(l,c)}removeGroup(e){super.removeGroup(e)}dispose(){super.dispose(),this._onDidLayoutfromJSON.dispose()}},Nn=class extends Lt{get panels(){return this.splitview.getViews()}get options(){return this._options}get length(){return this._panels.size}get orientation(){return this.splitview.orientation}get splitview(){return this._splitview}set splitview(e){this._splitview&&this._splitview.dispose(),this._splitview=e,this._splitviewChangeDisposable.value=new P(this._splitview.onDidSashEnd(()=>{this._onDidLayoutChange.fire({reasons:new Set(["geometry"])})}),this._splitview.onDidAddView(t=>this._onDidAddView.fire(t)),this._splitview.onDidRemoveView(t=>this._onDidRemoveView.fire(t)))}get minimumSize(){return this.splitview.minimumSize}get maximumSize(){return this.splitview.maximumSize}get height(){return this.splitview.orientation==="HORIZONTAL"?this.splitview.orthogonalSize:this.splitview.size}get width(){return this.splitview.orientation==="HORIZONTAL"?this.splitview.size:this.splitview.orthogonalSize}constructor(e,t){var i;super(document.createElement("div"),t.disableAutoResizing),this._splitviewChangeDisposable=new B,this._panels=new Map,this._onDidLayoutfromJSON=new m,this.onDidLayoutFromJSON=this._onDidLayoutfromJSON.event,this._onDidAddView=new m,this.onDidAddView=this._onDidAddView.event,this._onDidRemoveView=new m,this.onDidRemoveView=this._onDidRemoveView.event,this._onDidLayoutChange=new m,this.onDidLayoutChange=this._onDidLayoutChange.event,this.element.style.height="100%",this.element.style.width="100%",this._classNames=new Be(this.element),this._classNames.setClassNames((i=t.className)!==null&&i!==void 0?i:""),e.appendChild(this.element),this._options=t,this.splitview=new me(this.element,t),this.addDisposables(this._onDidAddView,this._onDidLayoutfromJSON,this._onDidRemoveView,this._onDidLayoutChange),this.layoutFromElement()}updateOptions(e){if("className"in e){var t;this._classNames.setClassNames((t=e.className)!==null&&t!==void 0?t:"")}if("disableAutoResizing"in e){var i;this.disableResizing=(i=e.disableAutoResizing)!==null&&i!==void 0?i:!1}if(typeof e.orientation=="string"&&e.orientation!==this.splitview.orientation){this.splitview.orientation=e.orientation;for(let n of this.panels)n.orientation=e.orientation}this._options=C(C({},this.options),e),this.splitview.layout(this.splitview.size,this.splitview.orthogonalSize)}focus(){var e;(e=this._activePanel)===null||e===void 0||e.focus()}movePanel(e,t){this.splitview.moveView(e,t)}setVisible(e,t){let i=this.panels.indexOf(e);this.splitview.setViewVisible(i,t)}setActive(e,t){this._activePanel=e,this.panels.filter(i=>i!==e).forEach(i=>{i.api._onDidActiveChange.fire({isActive:!1}),t||i.focus()}),e.api._onDidActiveChange.fire({isActive:!0}),t||e.focus()}removePanel(e,t){let i=this._panels.get(e.id);if(!i)throw new Error(`unknown splitview panel ${e.id}`);i.dispose(),this._panels.delete(e.id);let n=this.panels.indexOf(e);this.splitview.removeView(n,t).dispose();let o=this.panels;o.length>0&&this.setActive(o[o.length-1])}getPanel(e){return this.panels.find(t=>t.id===e)}addPanel(e){var t;if(this._panels.has(e.id))throw new Error(`panel ${e.id} already exists`);let i=this.options.createComponent({id:e.id,name:e.component});i.orientation=this.splitview.orientation,i.init({params:(t=e.params)!==null&&t!==void 0?t:{},minimumSize:e.minimumSize,maximumSize:e.maximumSize,snap:e.snap,priority:e.priority,accessor:this});let n=typeof e.size=="number"?e.size:Y.Distribute,o=typeof e.index=="number"?e.index:void 0;return this.splitview.addView(i,n,o),this.doAddView(i),this.setActive(i),i}layout(e,t){let[i,n]=this.splitview.orientation==="HORIZONTAL"?[e,t]:[t,e];this.splitview.layout(i,n)}doAddView(e){let t=e.api.onDidFocusChange(i=>{i.isFocused&&this.setActive(e,!0)});this._panels.set(e.id,t)}toJSON(){var e;return{views:this.splitview.getViews().map((t,i)=>{let n=this.splitview.getViewCachedVisibleSize(i),o=typeof n=="number";return C({size:o?n:this.splitview.getViewSize(i),data:t.toJSON(),snap:!!t.snap,priority:t.priority},o?{visible:!1}:{})}),activeView:(e=this._activePanel)===null||e===void 0?void 0:e.id,size:this.splitview.size,orientation:this.splitview.orientation}}fromJSON(e){this.clear();let{views:t,orientation:i,size:n,activeView:o}=e,r=[],s=this.width,a=this.height;if(this.splitview=new me(this.element,{orientation:i,proportionalLayout:this.options.proportionalLayout,descriptor:{size:n,views:t.map(d=>{let l=d.data;if(this._panels.has(l.id))throw new Error(`panel ${l.id} already exists`);let h=this.options.createComponent({id:l.id,name:l.component});return r.push(()=>{var c;h.init({params:(c=l.params)!==null&&c!==void 0?c:{},minimumSize:l.minimumSize,maximumSize:l.maximumSize,snap:d.snap,priority:d.priority,accessor:this}),d.visible===!1&&h.setVisible(!1)}),h.orientation=i,this.doAddView(h),setTimeout(()=>{this._onDidAddView.fire(h)},0),{size:d.size,view:h,visible:d.visible}})}}),this.layout(s,a),r.forEach(d=>d()),typeof o=="string"){let d=this.getPanel(o);d&&this.setActive(d)}this._onDidLayoutfromJSON.fire()}clear(){for(let e of this._panels.values())e.dispose();for(this._panels.clear();this.splitview.length>0;)this.splitview.removeView(0,Y.Distribute,!0).dispose()}dispose(){for(let t of this._panels.values())t.dispose();this._panels.clear();let e=this.splitview.getViews();this._splitviewChangeDisposable.dispose(),this.splitview.dispose();for(let t of e)t.dispose();this.element.remove(),super.dispose()}},Vn=class extends P{get element(){return this._element}constructor(){super(),this._expandedIcon=qo(),this._collapsedIcon=Ji(),this.disposable=new B,this.apiRef={api:null},this._element=document.createElement("div"),this.element.className="dv-default-header",this._content=document.createElement("span"),this._expander=document.createElement("div"),this._expander.className="dv-pane-header-icon",this.element.appendChild(this._expander),this.element.appendChild(this._content),this.addDisposables(z(this._element,"click",()=>{var e;(e=this.apiRef.api)===null||e===void 0||e.setExpanded(!this.apiRef.api.isExpanded)}))}init(e){this.apiRef.api=e.api,this._content.textContent=e.title,this.updateIcon(),this.disposable.value=e.api.onDidExpansionChange(()=>{this.updateIcon()})}updateIcon(){var e;let t=!!(!((e=this.apiRef.api)===null||e===void 0)&&e.isExpanded);x(this._expander,"collapsed",!t),t?(this._expander.contains(this._collapsedIcon)&&this._collapsedIcon.remove(),this._expander.contains(this._expandedIcon)||this._expander.appendChild(this._expandedIcon)):(this._expander.contains(this._expandedIcon)&&this._expandedIcon.remove(),this._expander.contains(this._collapsedIcon)||this._expander.appendChild(this._collapsedIcon))}update(e){}dispose(){this.disposable.dispose(),super.dispose()}};let Ms=Pt(),Wn=22,Hn=0,Fn=Number.MAX_SAFE_INTEGER;var di=class extends Bi{constructor(e){super({accessor:e.accessor,id:e.id,component:e.component,headerComponent:e.headerComponent,orientation:e.orientation,isExpanded:e.isExpanded,disableDnd:e.disableDnd,headerSize:e.headerSize,minimumBodySize:e.minimumBodySize,maximumBodySize:e.maximumBodySize}),this.options=e}getBodyComponent(){return this.options.body}getHeaderComponent(){return this.options.header}},Bn=class extends Lt{get id(){return this._id}get panels(){return this.paneview.getPanes()}set paneview(e){this._paneview=e,this._disposable.value=new P(this._paneview.onDidChange(()=>{this._onDidLayoutChange.fire({reasons:new Set(["geometry"])})}),this._paneview.onDidAddView(t=>this._onDidAddView.fire(t)),this._paneview.onDidRemoveView(t=>this._onDidRemoveView.fire(t)))}get paneview(){return this._paneview}get minimumSize(){return this.paneview.minimumSize}get maximumSize(){return this.paneview.maximumSize}get height(){return this.paneview.orientation==="HORIZONTAL"?this.paneview.orthogonalSize:this.paneview.size}get width(){return this.paneview.orientation==="HORIZONTAL"?this.paneview.size:this.paneview.orthogonalSize}get options(){return this._options}constructor(e,t){var i;super(document.createElement("div"),t.disableAutoResizing),this._id=Ms.next(),this._disposable=new B,this._viewDisposables=new Map,this._onDidLayoutfromJSON=new m,this.onDidLayoutFromJSON=this._onDidLayoutfromJSON.event,this._onDidLayoutChange=new m,this.onDidLayoutChange=this._onDidLayoutChange.event,this._onDidDrop=new m,this.onDidDrop=this._onDidDrop.event,this._onDidAddView=new m,this.onDidAddView=this._onDidAddView.event,this._onDidRemoveView=new m,this.onDidRemoveView=this._onDidRemoveView.event,this._onUnhandledDragOver=new m,this.onUnhandledDragOver=this._onUnhandledDragOver.event,this.element.style.height="100%",this.element.style.width="100%",this.addDisposables(this._onDidLayoutChange,this._onDidLayoutfromJSON,this._onDidDrop,this._onDidAddView,this._onDidRemoveView,this._onUnhandledDragOver),this._classNames=new Be(this.element),this._classNames.setClassNames((i=t.className)!==null&&i!==void 0?i:""),e.appendChild(this.element),this._options=t,this.paneview=new Je(this.element,{orientation:"VERTICAL"}),this.addDisposables(this._disposable)}setVisible(e,t){let i=this.panels.indexOf(e);this.paneview.setViewVisible(i,t)}focus(){}updateOptions(e){if("className"in e){var t;this._classNames.setClassNames((t=e.className)!==null&&t!==void 0?t:"")}if("disableAutoResizing"in e){var i;this.disableResizing=(i=e.disableAutoResizing)!==null&&i!==void 0?i:!1}this._options=C(C({},this.options),e)}addPanel(e){var t,i,n;let o=this.options.createComponent({id:e.id,name:e.component}),r;e.headerComponent&&this.options.createHeaderComponent&&(r=this.options.createHeaderComponent({id:e.id,name:e.headerComponent})),(t=r)!==null&&t!==void 0||(r=new Vn);let s=new di({id:e.id,component:e.component,headerComponent:e.headerComponent,header:r,body:o,orientation:"VERTICAL",isExpanded:!!e.isExpanded,disableDnd:!!this.options.disableDnd,accessor:this,headerSize:(i=e.headerSize)!==null&&i!==void 0?i:Wn,minimumBodySize:Hn,maximumBodySize:Fn});this.doAddPanel(s);let a=typeof e.size=="number"?e.size:Y.Distribute,d=typeof e.index=="number"?e.index:void 0;return s.init({params:(n=e.params)!==null&&n!==void 0?n:{},minimumBodySize:e.minimumBodySize,maximumBodySize:e.maximumBodySize,isExpanded:e.isExpanded,title:e.title,containerApi:new ze(this),accessor:this}),this.paneview.addPane(s,a,d),s.orientation=this.paneview.orientation,s}removePanel(e){let t=this.panels.indexOf(e);if(t<0)throw new Error(`unknown paneview panel ${e.id}`);this.paneview.removePane(t),this.doRemovePanel(e)}movePanel(e,t){this.paneview.moveView(e,t)}getPanel(e){return this.panels.find(t=>t.id===e)}layout(e,t){let[i,n]=this.paneview.orientation==="HORIZONTAL"?[e,t]:[t,e];this.paneview.layout(i,n)}toJSON(){let e=i=>i===Number.MAX_SAFE_INTEGER||i===Number.POSITIVE_INFINITY?void 0:i,t=i=>i<=0?void 0:i;return{views:this.paneview.getPanes().map((i,n)=>{let o=this.paneview.getViewCachedVisibleSize(n),r=typeof o=="number";return C({size:r?o:this.paneview.getViewSize(n),data:i.toJSON(),minimumSize:t(i.minimumBodySize),maximumSize:e(i.maximumBodySize),headerSize:i.headerSize,expanded:i.isExpanded()},r?{visible:!1}:{})}),size:this.paneview.size}}fromJSON(e){this.clear();let{views:t,size:i}=e,n=[],o=this.width,r=this.height;this.paneview.dispose(),this.paneview=new Je(this.element,{orientation:"VERTICAL",descriptor:{size:i,views:t.map(s=>{var a,d,l,h;let c=s.data,v=this.options.createComponent({id:c.id,name:c.component}),p;c.headerComponent&&this.options.createHeaderComponent&&(p=this.options.createHeaderComponent({id:c.id,name:c.headerComponent})),(a=p)!==null&&a!==void 0||(p=new Vn);let g=new di({id:c.id,component:c.component,headerComponent:c.headerComponent,header:p,body:v,orientation:"VERTICAL",isExpanded:!!s.expanded,disableDnd:!!this.options.disableDnd,accessor:this,headerSize:(d=s.headerSize)!==null&&d!==void 0?d:Wn,minimumBodySize:(l=s.minimumSize)!==null&&l!==void 0?l:Hn,maximumBodySize:(h=s.maximumSize)!==null&&h!==void 0?h:Fn});return this.doAddPanel(g),n.push(()=>{var u;g.init({params:(u=c.params)!==null&&u!==void 0?u:{},minimumBodySize:s.minimumSize,maximumBodySize:s.maximumSize,title:c.title,isExpanded:!!s.expanded,containerApi:new ze(this),accessor:this}),g.orientation=this.paneview.orientation,s.visible===!1&&g.setVisible(!1)}),setTimeout(()=>{this._onDidAddView.fire(g)},0),{size:s.size,view:g,visible:s.visible}})}}),this.layout(o,r),n.forEach(s=>s()),this._onDidLayoutfromJSON.fire()}clear(){for(let[i,n]of this._viewDisposables.entries())n.dispose();this._viewDisposables.clear();let e=this.width,t=this.height;this.paneview.dispose(),this.paneview=new Je(this.element,{orientation:"VERTICAL"}),this.layout(e,t)}doAddPanel(e){let t=new P(e.onDidDrop(i=>{this._onDidDrop.fire(i)}),e.onUnhandledDragOver(i=>{this._onUnhandledDragOver.fire(i)}));this._viewDisposables.set(e.id,t)}doRemovePanel(e){let t=this._viewDisposables.get(e.id);t&&(t.dispose(),this._viewDisposables.delete(e.id))}dispose(){super.dispose();for(let[e,t]of this._viewDisposables.entries())t.dispose();this._viewDisposables.clear(),this.element.remove(),this.paneview.dispose()}},Ls=class extends Ft{get priority(){return this._priority}set orientation(e){this._orientation=e}get orientation(){return this._orientation}get minimumSize(){let e=typeof this._minimumSize=="function"?this._minimumSize():this._minimumSize;return e!==this._evaluatedMinimumSize&&(this._evaluatedMinimumSize=e,this.updateConstraints()),e}get maximumSize(){let e=typeof this._maximumSize=="function"?this._maximumSize():this._maximumSize;return e!==this._evaluatedMaximumSize&&(this._evaluatedMaximumSize=e,this.updateConstraints()),e}get snap(){return this._snap}constructor(e,t){super(e,t,new Hi(e,t)),this._evaluatedMinimumSize=0,this._evaluatedMaximumSize=Number.POSITIVE_INFINITY,this._minimumSize=0,this._maximumSize=Number.POSITIVE_INFINITY,this._snap=!1,this._onDidChange=new m,this.onDidChange=this._onDidChange.event,this.api.initialize(this),this.addDisposables(this._onDidChange,this.api.onWillVisibilityChange(i=>{let{isVisible:n}=i,{accessor:o}=this._params;o.setVisible(this,n)}),this.api.onActiveChange(()=>{let{accessor:i}=this._params;i.setActive(this)}),this.api.onDidConstraintsChangeInternal(i=>{(typeof i.minimumSize=="number"||typeof i.minimumSize=="function")&&(this._minimumSize=i.minimumSize),(typeof i.maximumSize=="number"||typeof i.maximumSize=="function")&&(this._maximumSize=i.maximumSize),this.updateConstraints()}),this.api.onDidSizeChange(i=>{this._onDidChange.fire({size:i.size})}))}setVisible(e){this.api._onDidVisibilityChange.fire({isVisible:e})}setActive(e){this.api._onDidActiveChange.fire({isActive:e})}layout(e,t){let[i,n]=this.orientation==="HORIZONTAL"?[e,t]:[t,e];super.layout(i,n)}init(e){super.init(e),this._priority=e.priority,e.minimumSize&&(this._minimumSize=e.minimumSize),e.maximumSize&&(this._maximumSize=e.maximumSize),e.snap&&(this._snap=e.snap)}toJSON(){let e=i=>i===Number.MAX_SAFE_INTEGER||i===Number.POSITIVE_INFINITY?void 0:i,t=i=>i<=0?void 0:i;return C(C({},super.toJSON()),{},{minimumSize:t(this.minimumSize),maximumSize:e(this.maximumSize)})}updateConstraints(){this.api._onDidConstraintsChange.fire({maximumSize:this._evaluatedMaximumSize,minimumSize:this._evaluatedMinimumSize})}};function Rs(e,t){return new Rn(e,t).api}function $s(e,t){return new Ti(new Nn(e,t))}function Ns(e,t){return new Ai(new $n(e,t))}function Vs(e,t){return new ze(new Bn(e,t))}D.AdvancedDnDModule=xn,D.AdvancedDnDService=yn,D.BaseGrid=Rt,D.ContentContainer=Ui,D.ContextMenuController=zn,D.ContextMenuModule=Tn,D.DEFAULT_TAB_GROUP_COLORS=nt,D.DefaultDockviewDeserialzier=ln,D.DefaultTab=ei,D.DockviewApi=Ke,D.DockviewComponent=Rn,D.DockviewCompositeDisposable=P,D.DockviewDidDropEvent=$e,Object.defineProperty(D,"DockviewDisposable",{enumerable:!0,get:function(){return O}}),D.DockviewEmitter=m,Object.defineProperty(D,"DockviewEvent",{enumerable:!0,get:function(){return q}}),D.DockviewGroupPanel=Ne,D.DockviewGroupPanelModel=rn,D.DockviewMutableDisposable=B,D.DockviewPanel=be,D.DockviewUnhandledDragOverEvent=Xt,D.DockviewWillDropEvent=at,D.DockviewWillShowOverlayLocationEvent=Te,D.DraggablePaneviewPanel=Bi,D.EdgeGroupModule=gn,D.FloatingGroupModule=un,D.Gridview=Mt,D.GridviewApi=Ai,D.GridviewComponent=$n,D.GridviewPanel=sn,D.LayoutPriority=Do,D.LiveRegionModule=Dn,D.LocalSelectionTransfer=ve,D.OVERFLOW_MAX_TAB_ROWS_VARIABLE=rr,D.OVERFLOW_WRAP_TABS_CAPPED_CLASS=or,D.OVERFLOW_WRAP_TABS_CLASS=Yt,D.OVERFLOW_WRAP_TABS_VERTICAL_TAB_HEIGHT_VARIABLE=sr,D.Orientation=_o,D.PROPERTY_KEYS_DOCKVIEW=ar,D.PROPERTY_KEYS_GRIDVIEW=xo,D.PROPERTY_KEYS_PANEVIEW=Jo,D.PROPERTY_KEYS_SPLITVIEW=yo,D.PaneFramework=di,D.PaneTransfer=Se,D.PanelTransfer=j,D.Paneview=Je,D.PaneviewApi=ze,D.PaneviewComponent=Bn,D.PaneviewPanel=Fi,D.PaneviewUnhandledDragOverEvent=Ni,D.SashState=wo,Object.defineProperty(D,"Sizing",{enumerable:!0,get:function(){return Y}}),D.Splitview=me,D.SplitviewApi=Ti,D.SplitviewComponent=Nn,D.SplitviewPanel=Ls,D.Tab=Xi,D.TabGroupChipsModule=Cn,D.TabGroupChipsService=Sn,D.TabGroupColorPalette=Kt,D.applyTabGroupAccent=ot,D.clearRegisteredModules=Jr,D.createCloseButton=Yi,D.createDismissableLayer=In,D.createDockview=Rs,D.createGridview=Ns,D.createPaneview=Vs,D.createPinButton=Bt,D.createSplitview=$s,D.defineModule=he,D.directionToPosition=Vt,D.findRelativeZIndexParent=St,D.getActiveElement=Ue,D.getDirectionOrientation=Xe,D.getGridLocation=R,D.getLocationOrientation=Et,D.getPaneData=Ce,D.getPanelData=N,D.getPopoutUrlError=Ct,D.getRegisteredModules=pn,D.getRelativeLocation=Q,D.indexInParent=Pi,D.isAnyEdgeGroupEnabled=Qe,D.isEdgeGroupEnabled=Jt,D.isGridBranchNode=It,D.isGroupOptionsWithGroup=it,D.isGroupOptionsWithPanel=tt,D.isPanelOptionsWithGroup=Zt,D.isPanelOptionsWithPanel=et,D.orthogonal=le,D.positionToDirection=Ri,D.prefersReducedMotion=ho,D.registerModules=Yr,D.resolveMessages=$t,D.resolveOpaqueBackground=co,D.resolveTabGroupAccent=rt,D.themeAbyss=an,D.themeAbyssSpaced=Gr,D.themeCatppuccinMocha=Ar,D.themeCatppuccinMochaSpaced=Er,D.themeDark=xr,D.themeDracula=kr,D.themeGithubDark=Lr,D.themeGithubDarkSpaced=Rr,D.themeGithubLight=$r,D.themeGithubLightSpaced=Nr,D.themeLight=Sr,D.themeLightSpaced=Pr,D.themeMonokai=Ir,D.themeNord=zr,D.themeNordSpaced=Tr,D.themeSolarizedLight=Or,D.themeSolarizedLightSpaced=Mr,D.themeVisualStudio=Cr,D.toTarget=Pe})});export{Hs as a};
