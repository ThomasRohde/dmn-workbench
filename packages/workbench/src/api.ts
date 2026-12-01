/**
 * Talks to the extension process (extension.mjs). The page never touches files itself:
 * page -> fetch -> extension server -> node:fs. All URLs are relative, so the same page works
 * behind the random path prefix of the canvas and at the root of the dev server.
 */
export interface FileEntry { path: string; hasTests: boolean }
export interface ServerInfo { workspace: string; dev: boolean; version: string; copilot?: boolean; watching?: string }

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || `The request failed (${res.status}).`), { status: res.status });
  return body as T;
}
const post = <T>(url: string, body: unknown) => call<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const getInfo = () => call<ServerInfo>('api/info');
export const listFiles = async () => (await call<{ files: FileEntry[] }>('api/files')).files;
export const readFile = (path: string) => call<{ path: string; content: string; mtime: number }>('api/file?path=' + encodeURIComponent(path));
export async function readFileOrNull(path: string) {
  try { return await readFile(path); } catch (e) { if ((e as { status?: number }).status === 404) return null; throw e; }
}
export const writeFile = (path: string, content: string) => post<{ path: string; mtime: number }>('api/file', { path, content });
export const pushState = (state: unknown) => post('api/state', state).catch(() => {});
/** Send a request to the Copilot agent. `connected` is false in the standalone dev server. */
export const askCopilot = (prompt: string, title: string) => post<{ id: string; connected: boolean }>('api/ask', { prompt, title });

export interface AskUpdate { id: string; status: 'answered' | 'chat' | 'error'; text: string }

export interface AgentRequest { id: string; action: string; input: any }
export interface ServerEvents {
  onRequest(req: AgentRequest): Promise<unknown>;
  onFileChanged(path: string, mtime: number): void;
  onAskUpdate(update: AskUpdate): void;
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
  return () => source.close();
}
