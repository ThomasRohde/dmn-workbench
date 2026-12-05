/**
 * Not a part of the page. The build uses this file to put the editor libraries (CodeMirror, Lezer) into a file
 * of their own, so that no built file is larger than the limit of the Copilot app: see build.mjs.
 */
export * as autocomplete from '@codemirror/autocomplete';
export * as commands from '@codemirror/commands';
export * as langMarkdown from '@codemirror/lang-markdown';
export * as langYaml from '@codemirror/lang-yaml';
export * as language from '@codemirror/language';
export * as lint from '@codemirror/lint';
export * as state from '@codemirror/state';
export * as view from '@codemirror/view';
export * as highlight from '@lezer/highlight';
export * as feel from 'lezer-feel';
