/**
 * The preview of a built wizard in a stand-in host page, as the other hosts have it: the wizard in a frame, the
 * message that it sends on Submit, and the answer of the host. The page of the plugin is a frame in the chat app
 * and cannot show it, so the server gives it to the browser of the user from a small server on this computer
 * (127.0.0.1, a free port, a random first part of the path). It serves the three files of the preview page and
 * the wizard files that this process built. Nothing else, and nothing is written.
 */
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { basename } from 'node:path';
import { PREVIEW_SANDBOX, openWithSystem, previewCopy, previewInfo } from '@dmn-workbench/host-core';
import { builtWizardFile } from './wizard-file';

const pages: Record<string, string> = { 'preview.html': 'text/html', 'preview.js': 'text/javascript', 'preview.css': 'text/css' };
const token = randomBytes(16).toString('hex');
/** The models with a preview, by their number in the address. */
const models: string[] = [];
let server: Promise<Server> | undefined;

function start(): Promise<Server> {
  return server ??= new Promise((done, reject) => {
    const made = createServer(async (req, res) => {
      const send = (status: number, type: string, body: string | Buffer, more: Record<string, string> = {}) => {
        res.writeHead(status, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...more });
        res.end(body);
      };
      const json = (status: number, value: unknown) => send(status, 'application/json', JSON.stringify(value));
      try {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        const [, first, number, ...rest] = url.pathname.split('/');
        const model = models[Number(number)];
        const resource = rest.join('/');
        if (req.method !== 'GET' || first !== token || !model) return json(404, { error: 'Not found.' });
        if (pages[resource]) return send(200, pages[resource], await readFile(new URL('./preview/' + resource, import.meta.url)));
        if (resource !== 'api/wizard/preview-info' && resource !== 'api/wizard/preview-frame') return json(404, { error: 'Not found.' });
        let built: Awaited<ReturnType<typeof builtWizardFile>>;
        try { built = await builtWizardFile(model); } catch (error) { return json(409, { error: (error as Error).message }); }
        if (url.searchParams.get('path') !== basename(built.full)) return json(404, { error: 'The file does not exist.' });
        if (resource === 'api/wizard/preview-info') {
          const info = previewInfo(built.text);
          return info ? json(200, { path: basename(built.full), ...info }) : json(409, { error: 'This file is not a built wizard. Build the HTML file again.' });
        }
        // The copy for the frame. The frame has no origin, also when the address is opened by itself.
        const copy = previewCopy(built.text);
        if (copy === null) return json(409, { error: 'This file is not a built wizard. Build the HTML file again.' });
        return send(200, 'text/html', copy, { 'Content-Security-Policy': `sandbox ${PREVIEW_SANDBOX}` });
      } catch (error) {
        if (!res.headersSent) json(500, { error: (error as Error).message }); else res.end();
      }
    });
    made.once('error', reject);
    // The server must not keep the plugin process alive after the chat app closed it.
    made.listen(0, '127.0.0.1', () => { made.unref(); done(made); });
  });
}

/** Opens the preview page of the built wizard of a model in the browser of the user. */
export async function openWizardPreview(modelPath: string) {
  const { full, text } = await builtWizardFile(modelPath);
  const info = previewInfo(text);
  if (!info) throw new Error('This file is not a built wizard. Build the HTML file again.');
  if (!models.includes(modelPath)) models.push(modelPath);
  const { port } = (await start()).address() as AddressInfo;
  const url = `http://127.0.0.1:${port}/${token}/${models.indexOf(modelPath)}/preview.html?path=${encodeURIComponent(basename(full))}`;
  // A test reads the address and opens no browser.
  if (!process.env.DMN_WORKBENCH_TEST_NO_BROWSER) await openWithSystem(url);
  return { ok: true, path: basename(full), url, submit: info.submit };
}
