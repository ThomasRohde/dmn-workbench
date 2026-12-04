/**
 * The Export dialog: the diagram of the model as a picture, for a wiki page, a document or a mail.
 *
 * "Copy" puts the picture on the clipboard. "Save" writes a file next to the model: the host writes it, because
 * the page of a canvas cannot save a file by itself.
 */
import { useMemo, useState } from 'preact/hooks';
import * as api from '../api';
import { useStore, setState, toast, isDirty } from '../store';
import { Dialog } from '../components/Dialogs';
import { IconClose, IconCopy, IconOpen, IconSave } from '../components/icons';
import { diagramSvg, svgToPng, type DiagramSvg } from './diagram-svg';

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
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('The clipboard cannot take a picture here.');
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': svgToPng(picture, scale) })]);
}

interface Saved { path: string; fullPath: string; bytes: number }

export function ExportDialog() {
  const s = useStore();
  const [background, setBackground] = useState(true);
  const [scale, setScale] = useState(2);
  const [busy, setBusy] = useState('');
  const [saved, setSaved] = useState<Saved | null>(null);
  const picture = useMemo(() => (s.model ? diagramSvg(s.model, { background }) : null), [s.model, s.importsRev, background]);
  const close = () => setState({ exportOpen: false });
  if (!s.model) return null;
  const file = s.filePath;

  /** Runs one button. The other buttons wait, and a failure shows as a message. */
  const run = (name: string, work: () => Promise<void>) => async () => {
    if (busy) return;
    // the button is off while it works, and a button that is off loses the keys: so the focus goes back to it
    const from = document.activeElement as HTMLElement | null;
    setBusy(name);
    try { await work(); } catch (error) { toast(why(error), 'error'); } finally {
      setBusy('');
      requestAnimationFrame(() => { if (from?.isConnected && (document.activeElement === from || document.activeElement === document.body)) { from.blur(); from.focus(); } });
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
    try { await navigator.clipboard.writeText(picture.svg); } catch { throw new Error('The clipboard cannot be used here. Use "Save as SVG" and take the file.'); }
    toast('The SVG text of the diagram is on the clipboard.');
  });
  const open = run('open', async () => {
    if (!saved) return;
    try { await api.openExport(saved.path); toast('The file opens with the program of your computer for it.'); } catch (error) { throw new Error(`The host could not open the file (${why(error)}). Copy the path and open the file yourself.`); }
  });
  const copyPath = run('copy-path', async () => {
    if (!saved) return;
    try { await navigator.clipboard.writeText(saved.fullPath); toast('The path is on the clipboard.'); } catch { throw new Error('The clipboard cannot be used here. Select the path and copy it.'); }
  });

  return (
    <Dialog label="Export" cls="export-dialog" onClose={close}>
      <div class="dialog-head">
        <h2>Export</h2>
        <span class="grow" />
        <button class="btn ghost icon" aria-label="Close" onClick={close}><IconClose /></button>
      </div>
      <div class="dialog-body">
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
                <label class="ex-check"><input type="checkbox" checked={background} onChange={e => setBackground((e.target as HTMLInputElement).checked)} /> White background</label>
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
