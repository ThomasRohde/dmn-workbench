/**
 * Not a part of the page. The build uses this file to put the other libraries (Preact, YAML, the graph layout,
 * D3) into a file of their own, so that no built file is larger than the limit of the Copilot app: see build.mjs.
 */
export * as dagre from '@dagrejs/dagre';
export * as selection from 'd3-selection';
export * as zoom from 'd3-zoom';
export * as preact from 'preact';
export * as hooks from 'preact/hooks';
export * as jsx from 'preact/jsx-runtime';
export * as yaml from 'yaml';
