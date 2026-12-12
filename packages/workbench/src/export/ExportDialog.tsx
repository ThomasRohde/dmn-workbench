/**
 * The Export dialog: the diagram of the model as a picture, and the documentation of the model as formatted
 * content, as a page for print and as Markdown. For a wiki page, a document or a mail. Since 1.19 also the
 * decision service that a build exports (ServiceSection.tsx).
 *
 * "Copy" puts the content on the clipboard. "Save" writes a file next to the model: the host writes it, because
 * the page of a canvas cannot save a file by itself.
 */
import { useMemo, useState } from 'preact/hooks';
import * as api from '../api';
import { useStore, setState, toast, isDirty } from '../store';
import { Dialog } from '../components/Dialogs';
import { IconClose, IconCopy, IconOpen, IconSave } from '../components/icons';
import { diagramSvg, svgToPng, type DiagramSvg } from './diagram-svg';
import { elementDoc, modelDoc, type Block } from './doc';
import { htmlDocument, toClipboardHtml } from './doc-html';
import { toMarkdown } from './doc-markdown';
import { activeDoc, clipboard } from '../windows';
import { KIND_LABEL } from '../model-ops';
import { ServiceSection, type PreviewChoice } from './ServiceSection';
import { Delivery } from './Delivery';

const SCALES: [number, string][] = [[1, 'Normal'], [2, 'Sharp (2x)'], [4, 'Large (4x)']];
const kb = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
const baseName = (path: string) => path.split('/').pop() ?? path;
const why = (error: unknown) => String((error as Error)?.message ?? error);

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

/** The diagram as a picture on the clipboard. The browser gets a promise, so that the click still counts when the picture is ready. */
export async function copyPicture(picture: DiagramSvg, scale: number): Promise<void> {
  const board = clipboard();
  if (!board?.write || typeof ClipboardItem === 'undefined') throw new Error('The clipboard cannot take a picture here.');
  await board.write([new ClipboardItem({ 'image/png': svgToPng(picture, scale) })]);
}

/**
 * The documentation on the clipboard, in two forms. A program that takes formatted content (Confluence, Word,
 * Outlook, Teams) reads the HTML and shows real headings and tables. A plain text field reads the Markdown.
 */
export async function copyFormatted(blocks: Block[]): Promise<void> {
  const board = clipboard();
  if (!board?.write || typeof ClipboardItem === 'undefined') throw new Error('The clipboard cannot take formatted content here.');
  await board.write([new ClipboardItem({
    'text/html': new Blob([toClipboardHtml(blocks)], { type: 'text/html' }),
    'text/plain': new Blob([toMarkdown(blocks)], { type: 'text/plain' }),
  })]);
}

const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

interface Saved { path: string; fullPath: string; bytes: number }

export function ExportDialog() {
  const s = useStore();
  const [background, setBackground] = useState(true);
  const [scale, setScale] = useState(2);
  const [busy, setBusy] = useState('');
  const [saved, setSaved] = useState<Saved | null>(null);
  const [preview, setPreview] = useState<PreviewChoice | null>(null);
  const picture = useMemo(() => (s.model ? diagramSvg(s.model, { background }) : null), [s.model, s.importsRev, background]);
  const [scope, setScope] = useState('');
  const [withTypes, setWithTypes] = useState(true);
  const [withTests, setWithTests] = useState(true);
  const [withDiagram, setWithDiagram] = useState(true);
  const close = () => setState({ exportOpen: false });
  const back = () => {
    setPreview(null);
    requestAnimationFrame(() => activeDoc().querySelector<HTMLElement>('[data-export="preview-case"]')?.focus());
  };
  if (!s.model) return null;
  const model = s.model;
  const file = s.filePath;
  const elements = model.drgElements;
  const one = elements.find(e => e.id === scope) ?? null;
  const hasTests = s.tests.cases.length > 0;
  const hasTypes = model.itemDefinitions.length > 0;
  /** The blocks of the documentation. `diagram`: with the place for the picture (only a file has one). */
  const blocks = (diagram: boolean): Block[] => one ? elementDoc(model, one)
    : modelDoc(model, { file: file ? baseName(file) : null, date: today(), diagram: diagram && withDiagram && !!picture, types: withTypes, tests: withTests ? s.tests : null });
  const what = one ? `"${one.name}"` : 'The documentation';

  /** Runs one button. The other buttons wait, and a failure shows as a message. */
  const run = (name: string, work: () => Promise<void>) => async () => {
    if (busy) return;
    // the button is off while it works, and a button that is off loses the keys: so the focus goes back to it
    const doc = activeDoc();
    const from = doc.activeElement as HTMLElement | null;
    setBusy(name);
    try { await work(); } catch (error) { toast(why(error), 'error'); } finally {
      setBusy('');
      requestAnimationFrame(() => { if (from?.isConnected && (doc.activeElement === from || doc.activeElement === doc.body)) { from.blur(); from.focus(); } });
    }
  };
  const save = (kind: 'svg' | 'png') => run('save-' + kind, async () => {
    if (!picture || !file) return;
    const content = kind === 'svg' ? picture.svg : await toBase64(await svgToPng(picture, scale));
    const result = await api.exportFile(file, kind, content);
    setSaved(result);
    toast(`Saved ${baseName(result.path)} next to the model.`);
  });
  const copyPng = run('copy-png', async () => {
    if (!picture) return;
    try { await copyPicture(picture, scale); } catch (error) { throw new Error(`The picture is not on the clipboard (${why(error)}). Use "Save as PNG" and take the file.`); }
    toast('The diagram is on the clipboard, as a picture. Paste it into the page or the document.');
  });
  const copySvg = run('copy-svg', async () => {
    if (!picture) return;
    try { await clipboard()!.writeText(picture.svg); } catch { throw new Error('The clipboard cannot be used here. Use "Save as SVG" and take the file.'); }
    toast('The SVG text of the diagram is on the clipboard.');
  });
  const copyDoc = run('copy-doc', async () => {
    try { await copyFormatted(blocks(false)); } catch (error) { throw new Error(`The content is not on the clipboard (${why(error)}). Use "Save as HTML file", open the file and copy from there.`); }
    toast(`${what} is on the clipboard, with headings and tables. Paste it into the page, the document or the mail.`);
  });
  const copyMd = run('copy-md', async () => {
    try { await clipboard()!.writeText(toMarkdown(blocks(false))); } catch { throw new Error('The clipboard cannot be used here. Use "Save as Markdown file" and take the file.'); }
    toast(`${what} is on the clipboard, as Markdown.`);
  });
  const saveHtml = run('save-html', async () => {
    if (!file) return;
    const result = await api.exportFile(file, 'html', htmlDocument(one ? `${one.name} - ${model.name}` : model.name || 'Decision model', blocks(true), picture?.svg));
    setSaved(result);
    toast(`Saved ${baseName(result.path)} next to the model. Open it and print it to get a PDF file.`);
  });
  const saveMd = run('save-md', async () => {
    if (!file) return;
    const list = blocks(true);
    // Markdown holds no picture. So the diagram is saved as its own file, and the text points to it.
    const diagram = list.some(b => b.kind === 'diagram') && picture ? baseName((await api.exportFile(file, 'svg', picture.svg)).path) : null;
    const result = await api.exportFile(file, 'md', toMarkdown(list, diagram));
    setSaved(result);
    toast(diagram ? `Saved ${baseName(result.path)} and ${diagram} next to the model.` : `Saved ${baseName(result.path)} next to the model.`);
  });
  const open = run('open', async () => {
    if (!saved) return;
    try { await api.openExport(saved.path); toast('The file opens with the program of your computer for it.'); } catch (error) { throw new Error(`The host could not open the file (${why(error)}). Copy the path and open the file yourself.`); }
  });
  const copyPath = run('copy-path', async () => {
    if (!saved) return;
    try { await clipboard()!.writeText(saved.fullPath); toast('The path is on the clipboard.'); } catch { throw new Error('The clipboard cannot be used here. Select the path and copy it.'); }
  });

  return (
    <Dialog label={preview ? 'Preview one case' : 'Export'} cls={preview ? 'export-dialog delivery' : 'export-dialog'} onClose={close}>
      <div class="dialog-head">
        {preview && <button class="btn sm" onClick={back}>Back to Export</button>}
        <h2>{preview ? 'Preview one case' : 'Export'}</h2>
        <span class="grow" />
        <button class="btn ghost icon" aria-label="Close" onClick={close}><IconClose /></button>
      </div>
      {preview && <div class="dialog-body delivery-body"><Delivery s={s} choice={preview} /></div>}
      <div class="dialog-body" style={{ display: preview ? 'none' : undefined }}>
        <section class="ex-part" aria-labelledby="ex-diagram">
          <div class="ex-head">
            <h3 id="ex-diagram">Diagram</h3>
            <p class="muted small">The Map as a picture, for a wiki page, a document or a mail. The picture is always in the light colours.{isDirty(s) ? ' It shows the model as it is now, with the changes that are not saved.' : ''}</p>
          </div>
          {picture ? (
            <>
              <div class={`ex-preview${background ? '' : ' clear'}`} data-export-preview>
                <img alt={`The diagram of ${s.model.name || 'the model'}`} src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(picture.svg)} width={picture.width} height={picture.height} />
              </div>
              <div class="ex-options">
                <label class="ex-check"><input type="checkbox" data-export-background checked={background} onChange={e => setBackground((e.target as HTMLInputElement).checked)} /> White background</label>
                <label class="ex-select">Size of the PNG picture
                  <select class="input" value={scale} data-export-scale onChange={e => setScale(Number((e.target as HTMLSelectElement).value))}>
                    {SCALES.map(([value, label]) => <option value={value}>{label}: {Math.round(picture.width * value)} × {Math.round(picture.height * value)}</option>)}
                  </select>
                </label>
              </div>
              <div class="ex-actions">
                <button class="btn primary" data-autofocus data-export="copy-png" disabled={!!busy} title="Put the diagram on the clipboard as a picture. Paste it into Confluence, Word, a mail or a chat." onClick={copyPng}><IconCopy />Copy as picture</button>
                <button class="btn" data-export="save-png" disabled={!!busy || !file} title="Write a PNG file next to the model" onClick={save('png')}><IconSave />Save as PNG</button>
                <button class="btn" data-export="save-svg" disabled={!!busy || !file} title="Write an SVG file next to the model. An SVG picture stays sharp at every size." onClick={save('svg')}><IconSave />Save as SVG</button>
                <button class="btn ghost" data-export="copy-svg" disabled={!!busy} title="Put the SVG text on the clipboard" onClick={copySvg}>Copy SVG text</button>
              </div>
            </>
          ) : <p class="ex-empty">The Map has no nodes yet, so there is no diagram to export.</p>}
        </section>
        <section class="ex-part" aria-labelledby="ex-doc">
          <div class="ex-head">
            <h3 id="ex-doc">Documentation</h3>
            <p class="muted small">The model in words and tables: the inputs, each decision with its logic, the data types and the test cases. Decision tables stay real tables.</p>
          </div>
          <div class="ex-options">
            <label class="ex-select">What
              <select class="input" value={scope} data-doc-scope onChange={e => setScope((e.target as HTMLSelectElement).value)}>
                <option value="">The whole model</option>
                {elements.map(e => <option value={e.id}>{KIND_LABEL[e.kind]}: {e.name || 'No name'}</option>)}
              </select>
            </label>
            {!one && hasTypes && <label class="ex-check"><input type="checkbox" data-doc-opt="types" checked={withTypes} onChange={e => setWithTypes((e.target as HTMLInputElement).checked)} /> Data types</label>}
            {!one && hasTests && <label class="ex-check"><input type="checkbox" data-doc-opt="tests" checked={withTests} onChange={e => setWithTests((e.target as HTMLInputElement).checked)} /> Test cases</label>}
            {!one && picture && <label class="ex-check" title="A copy holds no picture. Use &quot;Copy as picture&quot; for the diagram."><input type="checkbox" data-doc-opt="diagram" checked={withDiagram} onChange={e => setWithDiagram((e.target as HTMLInputElement).checked)} /> Diagram, in the files</label>}
          </div>
          <div class="ex-actions">
            <button class="btn primary" data-export="copy-doc" disabled={!!busy} title="Put the documentation on the clipboard with headings and tables. Paste it into Confluence, Word, a mail or a chat." onClick={copyDoc}><IconCopy />Copy formatted</button>
            <button class="btn" data-export="save-html" disabled={!!busy || !file} title="Write one HTML file next to the model. It opens in a browser and prints well, also to a PDF file." onClick={saveHtml}><IconSave />Save as HTML file</button>
            <button class="btn" data-export="save-md" disabled={!!busy || !file} title="Write a Markdown file next to the model, for a wiki or a repository" onClick={saveMd}><IconSave />Save as Markdown file</button>
            <button class="btn ghost" data-export="copy-md" disabled={!!busy} title="Put the documentation on the clipboard as Markdown text" onClick={copyMd}>Copy as Markdown</button>
          </div>
          <p class="muted small">A copy holds no picture: add the diagram with "Copy as picture". For a PDF file, save the HTML file, open it and print it.</p>
        </section>
        <ServiceSection s={s} busy={busy} run={run} preview={setPreview} />
        <section class="ex-part ex-result" aria-live="polite">
          {saved && (
            <div class="ex-saved" role="status" data-export-saved>
              <div class="ex-saved-text">
                <span><b>Saved {baseName(saved.path)}</b> · {kb(saved.bytes)}</span>
                <span class="mono small ex-path" title={saved.fullPath}>{saved.fullPath}</span>
              </div>
              <span class="grow" />
              <button class="btn sm" data-export="open" disabled={!!busy} onClick={open}><IconOpen />Open</button>
              <button class="btn sm" disabled={!!busy} onClick={copyPath}><IconCopy />Copy path</button>
            </div>
          )}
        </section>
      </div>
    </Dialog>
  );
}
