/** What the preview of a built wizard reads from the file, and the copy that its frame shows. */
import { describe, expect, it } from 'vitest';
import { previewCopy, previewInfo } from '../src/wizard-preview';

const built = (data: unknown) => `<!doctype html><html><head><title>W</title></head><body><div id="app"></div>
<script type="application/json" id="wizard-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script>/* the wizard */</script></body></html>`;
const dataOf = (html: string) => JSON.parse(/id="wizard-data">([\s\S]*?)<\/script>/.exec(html)![1]);
const withSubmit = (targetOrigin: string, label?: string) => ({
  mode: 'form',
  meta: { modelFile: 'loan.dmn' },
  sidecar: { presentation: { title: ' Loan check ' }, export: { explicitActions: ['print', 'submit'], submit: { targetOrigin, ...(label ? { label } : {}) } }, note: 'a </script> in a text' },
});

describe('the preview of a built wizard', () => {
  it('reads the title, the mode, the model and the Submit setting', () => {
    expect(previewInfo(built(withSubmit('https://example.sharepoint.com', 'Send to the case')))).toEqual({
      title: 'Loan check', mode: 'form', model: 'loan.dmn', submit: { targetOrigin: 'https://example.sharepoint.com', label: 'Send to the case' },
    });
  });
  it('says that a wizard has no Submit', () => {
    expect(previewInfo(built({ mode: 'guided', meta: { modelFile: 'loan.dmn' }, sidecar: { export: { explicitActions: ['print'] } } }))).toEqual({ title: 'loan.dmn', mode: 'guided', model: 'loan.dmn', submit: null });
    // a Submit setting that the result page does not use
    expect(previewInfo(built({ sidecar: { export: { explicitActions: ['print'], submit: { targetOrigin: 'https://a.example' } } } }))?.submit).toBeNull();
    expect(previewInfo(built({}))).toEqual({ title: 'Wizard', mode: 'form', model: null, submit: null });
  });
  it('knows a text that is not a built wizard', () => {
    for (const text of ['', '<!doctype html><title>other</title>', '<script type="application/json" id="wizard-data">not json</script>', '<script type="application/json" id="wizard-data">[1]</script>']) {
      expect(previewInfo(text)).toBeNull();
      expect(previewCopy(text)).toBeNull();
    }
  });
  it('changes only the origin that may get the result', () => {
    const data = withSubmit('https://example.sharepoint.com', 'Send');
    const html = built(data);
    const copy = previewCopy(html)!;
    expect(dataOf(copy)).toEqual({ ...data, sidecar: { ...data.sidecar, export: { ...data.sidecar.export, submit: { targetOrigin: '*', label: 'Send' } } } });
    // all that is around the data stays, and no text of the data can end the element
    const [before, after] = html.split(/<script type="application\/json" id="wizard-data">[\s\S]*?<\/script>/);
    expect(copy.startsWith(before)).toBe(true);
    expect(copy.endsWith(after)).toBe(true);
    expect(copy.match(/<\/script>/g)).toHaveLength(2);
  });
  it('keeps a file as it is when there is nothing to change', () => {
    const open = built(withSubmit('*'));
    expect(previewCopy(open)).toBe(open);
    const none = built({ mode: 'form', sidecar: null });
    expect(previewCopy(none)).toBe(none);
  });
  it('keeps a "$" in the data as it is', () => {
    const data = withSubmit('https://a.example', "$& and $1 and $'");
    expect(dataOf(previewCopy(built(data))!).sidecar.export.submit.label).toBe("$& and $1 and $'");
  });
});
