// Source for the bundled-library test. Built with `npm run build:probe` into
// .github/extensions/canvas-probe/ui/vendor/feel-editor.bundle.js
import { EditorView, basicSetup } from 'codemirror';
import { LRLanguage, LanguageSupport, syntaxHighlighting, HighlightStyle } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { parser } from 'lezer-feel';

const feelLanguage = LRLanguage.define({ parser, languageData: { commentTokens: { line: '//' } } });

const nordicLight = HighlightStyle.define([
  { tag: t.keyword, color: '#2f5d8a', fontWeight: '600' },
  { tag: [t.string, t.special(t.string)], color: '#3f7d5a' },
  { tag: t.number, color: '#a2562c' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#6b4fa0' },
  { tag: t.variableName, color: '#22303c' },
  { tag: t.comment, color: '#8696a3', fontStyle: 'italic' },
  { tag: t.operator, color: '#5b6b78' },
]);

/** Parse a FEEL expression and return a short summary of the syntax tree. */
export function parseFeel(source) {
  const tree = parser.parse(source);
  const nodes = [];
  let errors = 0;
  tree.iterate({
    enter(node) {
      if (node.type.isError) errors += 1;
      if (nodes.length < 40) nodes.push(node.name);
    },
  });
  return { top: tree.topNode.name, length: tree.length, errors, nodes };
}

/** Mount a CodeMirror 6 editor with FEEL highlighting. */
export function mountEditor(parent, doc) {
  return new EditorView({
    parent,
    doc,
    extensions: [basicSetup, new LanguageSupport(feelLanguage), syntaxHighlighting(nordicLight)],
  });
}
