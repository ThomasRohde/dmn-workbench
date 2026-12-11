/**
 * Talks to the host process (packages/host-core; for Copilot it is built into extension.mjs). The page never touches files itself:
 * page -> fetch -> extension server -> node:fs. All URLs are relative, so the same page works
 * behind the random path prefix of the canvas and at the root of the dev server.
 */
import { setCompanions } from './companions';

/**
 * `testsFile`, `sidecarFile` and `serviceFile` are there only when the file has another name than <name>.tests.yaml,
 * <name>.wizard.yaml and <name>.service.yaml (it ends in .yml). `hasService` is there only when the model has one.
 */
export interface FileEntry { path: string; hasTests: boolean; hasSidecar?: boolean; hasService?: boolean; testsFile?: string; sidecarFile?: string; serviceFile?: string }
export interface ServerInfo { /** True: the host has its own setting for the theme, and the page follows the system. */ hostTheme?: boolean; workspace: string; dev: boolean; version: string; copilot?: boolean; /** `copilot`, `mcp` or `none`. Without it: `copilot`. */ assistant?: string; watching?: string; wizardCompiler?: boolean }

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || `The request failed (${res.status}).`), { status: res.status });
  return body as T;
}
const post = <T>(url: string, body: unknown) => call<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const getInfo = () => call<ServerInfo>('api/info');
export const listFiles = async () => { const { files } = await call<{ files: FileEntry[] }>('api/files'); setCompanions(files); return files; };
/** Every .dmn file of the workspace with the namespace and the name of its model: for finding and choosing imported models. */
export const listModelIndex = async () => (await call<{ models: { path: string; namespace: string; name: string }[] }>('api/models')).models;
/** By path: the change time of the version that this page read last. */
const versions = new Map<string, number>();
export async function readFile(path: string) {
  const file = await call<{ path: string; content: string; mtime: number }>('api/file?path=' + encodeURIComponent(path));
  versions.set(path, file.mtime);
  return file;
}
/**
 * True when this page read the file after the change that the message is about. Such a message comes late where
 * the extension looks at the change times of the files (every 1.5 seconds) and does not use fs.watch.
 */
export const hasVersion = (path: string, mtime: number) => versions.get(path) === mtime;
export async function readFileOrNull(path: string) {
  try { return await readFile(path); } catch (e) { if ((e as { status?: number }).status === 404) return null; throw e; }
}
export const writeFile = (path: string, content: string) => post<{ path: string; mtime: number }>('api/file', { path, content });
/** Writes a new file. The host never replaces a file here: a path that is taken gives an error with the status 409. */
export const createFile = (path: string, content: string) => post<{ path: string; mtime: number }>('api/file', { path, content, create: true });
/** Removes a wizard sidecar file. The extension refuses other kinds of files. */
export const removeSidecarFile = (path: string) => post<{ path: string; removed: boolean }>('api/file/remove', { path });
export const pushState = (state: unknown) => post('api/state', state).catch(() => {});
/** Send a request to the Copilot agent. `connected` is false in the standalone dev server. */
export const askCopilot = (prompt: string, title: string) => post<{ id: string; connected: boolean }>('api/ask', { prompt, title });

/** What the extension says after it built (or could not build) the HTML file of a wizard. */
export interface WizardBuild {
  ok: boolean; mode: 'guided' | 'form';
  problems: { severity: 'error' | 'warning'; path: string; message: string; line?: number; column?: number }[];
  model: string; sidecar: string | null;
  /** Set when the file was written: the path in the workspace, the full path on disk and the size. */
  path?: string; fullPath?: string; bytes?: number;
}
/** Build <name>.wizard.html from the saved model and sidecar. */
export const buildWizard = (path: string) => post<WizardBuild>('api/wizard/build', { path });
/** The picture files (logo, pictures, icons) of the sidecar of a model, as data addresses by name, for the preview. */
export const wizardImages = (path: string, files: string[]) => post<{ images: Record<string, string> }>('api/wizard/images', { path, files });
/** The address that shows a built wizard file in a browser tab. */
export const wizardHtmlUrl = (path: string) => 'api/wizard/html?path=' + encodeURIComponent(path);
/** Ask the host to open a built wizard file in the browser of the user. */
/** The address of the preview page: the built wizard in a stand-in host page. */
export const wizardPreviewUrl = (path: string) => 'preview.html?path=' + encodeURIComponent(path);
/** Asks the host to open the preview page in the browser of the user. */
export const openWizardPreview = (path: string) => post<{ ok: boolean; url: string }>('api/wizard/preview', { path });
export const openWizardHtml = (path: string) => post<{ ok: boolean }>('api/wizard/open', { path });

export interface AskUpdate { id: string; status: 'answered' | 'chat' | 'error'; text: string }

export interface AgentRequest { id: string; action: string; input: any }
export interface ServerEvents {
  onRequest(req: AgentRequest): Promise<unknown>;
  onFileChanged(path: string, mtime: number): void;
  onAskUpdate(update: AskUpdate): void;
  onWizardBuilt?(result: WizardBuild): void;
}

/** Listen for pushes from the extension: agent requests and "the file changed on disk". */
export function connectEvents(handlers: ServerEvents): () => void {
  const source = new EventSource('api/events');
  source.addEventListener('request', async ev => {
    const req = JSON.parse((ev as MessageEvent).data) as AgentRequest;
    try {
      const result = await handlers.onRequest(req);
      await post('api/reply', { id: req.id, result: result ?? null });
    } catch (e) {
      await post('api/reply', { id: req.id, error: String((e as Error)?.message ?? e) }).catch(() => {});
    }
  });
  source.addEventListener('file-changed', ev => {
    const data = JSON.parse((ev as MessageEvent).data);
    handlers.onFileChanged(data.path, data.mtime);
  });
  source.addEventListener('ask-update', ev => handlers.onAskUpdate(JSON.parse((ev as MessageEvent).data) as AskUpdate));
  source.addEventListener('wizard-built', ev => handlers.onWizardBuilt?.(JSON.parse((ev as MessageEvent).data) as WizardBuild));
  return () => source.close();
}

// ---- export
export type ExportKind = 'svg' | 'png' | 'html' | 'md';
export interface ExportResult { ok: boolean; kind: ExportKind; path: string; fullPath: string; bytes: number }
/** Writes one export file next to the model. `content` is text, or base64 for a PNG picture. */
export const exportFile = (path: string, kind: ExportKind, content: string) => post<ExportResult>('api/export', { path, kind, content });
/** Asks the host to open an export file with the program of the computer for it. */
export const openExport = (path: string) => post<{ ok: boolean }>('api/export/open', { path });
