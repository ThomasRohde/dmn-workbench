/**
 * The preview of a built wizard in a stand-in host page.
 *
 * A built wizard that has Submit sends its result to the page around it. To try that, the user needs such a
 * page. The preview page (packages/preview) is one: it shows the built file in a frame, shows the message that
 * the wizard sends, and answers as a host would.
 *
 * This file reads what the preview needs from a built file, and makes the copy that the frame shows. The copy
 * differs from the file in one setting only: the origin that may get the result. A sidecar names the real host
 * there (https://example.sharepoint.com). The browser gives the message only to a page of that origin, so the
 * preview page (a page of this computer) would get nothing. In the copy the setting is `*`. The file on disk
 * stays as it is, and the preview shows the real setting.
 */

/** What the preview page shows about the built file. */
export interface PreviewInfo {
  /** The title of the wizard. */
  title: string;
  /** `form` or `guided`. */
  mode: string;
  /** The file name of the model. */
  model: string | null;
  /** The Submit setting of the sidecar, as it is in the file. Null: the wizard has no Submit. */
  submit: { targetOrigin: string; label: string | null } | null;
}

const DATA = /(<script type="application\/json" id="wizard-data">)([\s\S]*?)(<\/script>)/;
const isObj = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The data of a built wizard (the model, the sidecar, the mode). Null when the text is not a built wizard. */
function dataOf(html: string): Record<string, unknown> | null {
  const found = DATA.exec(html);
  if (!found) return null;
  try { const data: unknown = JSON.parse(found[2]); return isObj(data) ? data : null; } catch { return null; }
}

/** The Submit part of the sidecar, when the sidecar asks for Submit. */
function submitOf(data: Record<string, unknown>): Record<string, unknown> | null {
  const sidecar = data.sidecar;
  const exp = isObj(sidecar) ? sidecar.export : null;
  if (!isObj(exp) || !Array.isArray(exp.explicitActions) || !exp.explicitActions.includes('submit') || !isObj(exp.submit)) return null;
  return typeof exp.submit.targetOrigin === 'string' ? exp.submit : null;
}

export function previewInfo(html: string): PreviewInfo | null {
  const data = dataOf(html);
  if (!data) return null;
  const sidecar = isObj(data.sidecar) ? data.sidecar : null;
  const meta = isObj(data.meta) ? data.meta : {};
  const presentation = sidecar && isObj(sidecar.presentation) ? sidecar.presentation : {};
  const model = typeof meta.modelFile === 'string' ? meta.modelFile : null;
  const submit = submitOf(data);
  return {
    title: typeof presentation.title === 'string' && presentation.title.trim() ? presentation.title.trim() : model ?? 'Wizard',
    mode: typeof data.mode === 'string' ? data.mode : 'form',
    model,
    submit: submit ? { targetOrigin: String(submit.targetOrigin).trim(), label: typeof submit.label === 'string' && submit.label.trim() ? submit.label.trim() : null } : null,
  };
}

/**
 * The copy for the frame of the preview: the built file, with `*` as the origin that may get the result.
 * A file without Submit comes back as it is. Null when the text is not a built wizard.
 * The data block is not a script that runs, so the Content-Security-Policy of the file stays valid.
 */
export function previewCopy(html: string): string | null {
  const data = dataOf(html);
  if (!data) return null;
  const submit = submitOf(data);
  if (!submit || submit.targetOrigin === '*') return html;
  submit.targetOrigin = '*';
  // "<" is escaped as the compiler does it, so that no text in the data can end the element
  const text = JSON.stringify(data).replace(/</g, '\\u003c');
  return html.replace(DATA, (_all, open: string, _old: string, close: string) => open + text + close);
}
