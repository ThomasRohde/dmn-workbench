// A code view for the pages of the app: CodeMirror 6, read only, with the colours of JSON.
// build.mjs bundles this file to pages/code.js. A page loads it before its own script and calls window.codeView.
import { json } from '@codemirror/lang-json';
import { syntaxHighlighting } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { classHighlighter } from '@lezer/highlight';

// The look of the view. The colours are the variables of pages.css: they reach into the shadow tree.
const LOOK = `
.cm-editor { max-height: 345px; background: transparent; }
.cm-editor.cm-focused { outline: 2px solid var(--sky-500); outline-offset: -2px; }
.cm-editor .cm-scroller { font-family: var(--mono); font-size: 12.5px; line-height: 1.6; overflow: auto; }
.cm-editor .cm-content { padding: 12px 52px 12px 4px; color: var(--ink); caret-color: transparent; }
.cm-editor .cm-line { padding: 0 10px; }
.tok-propertyName { color: var(--navy-500); font-weight: 600; }
.tok-string { color: var(--success); }
.tok-number, .tok-bool, .tok-null { color: var(--sky-700); }
.tok-punctuation { color: var(--fg-3); }
`;

/**
 * Puts a read-only view of JSON text in `host`.
 * The view is in a shadow tree. There CodeMirror gives its styles as style sheet objects, and not as a
 * <style> element, which the content security policy of the pages (style-src 'self') does not allow.
 */
window.codeView = (host, label) => {
  const root = host.attachShadow({ mode: 'open' });
  const look = new CSSStyleSheet();
  look.replaceSync(LOOK);
  const view = new EditorView({
    root,
    parent: root,
    state: EditorState.create({
      doc: '',
      extensions: [
        json(),
        syntaxHighlighting(classHighlighter),
        EditorState.readOnly.of(true),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ 'aria-label': label, 'aria-readonly': 'true', spellcheck: 'false' }),
      ],
    }),
  });
  // after the sheets of CodeMirror, so that the look above wins
  root.adoptedStyleSheets = [...root.adoptedStyleSheets, look];
  return {
    set(text) { view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor: 0 } }); view.scrollDOM.scrollTop = 0; },
    text: () => view.state.doc.toString(),
  };
};
