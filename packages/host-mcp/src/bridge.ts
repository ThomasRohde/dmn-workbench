/**
 * The bridge: an MCP server over stdio, for an assistant that starts a command and does not connect to an address.
 * The assistant starts the bridge. The bridge finds the running desktop app through its connection file and
 * passes each action on to it.
 *
 * So the settings of the assistant name a command only: no address and no token, and they stay right when the
 * app changes its port or its token. And the assistant gets a clear answer when the app does not run.
 *
 * The bridge has the same tools, resources, prompts and skills as the server of the app: it is built by the same
 * function (`buildServer`), with actions that go to the app.
 */
import { readFile } from 'node:fs/promises';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { Transport } from '@modelcontextprotocol/server';
import { serveStdio, type StdioServerHandle } from '@modelcontextprotocol/server/stdio';
import { ACTIONS, type Action } from '@dmn-workbench/host-core';
import { buildServer, type ActionSource } from './server';
import type { LoadedSkills } from './skills';

export const NOT_RUNNING = 'DMN Workbench does not run. Ask the user to start DMN Workbench and to open a folder there. Then call the action again.';

export interface BridgeOptions {
  /** The file that the running app writes: its address and its token. */
  connectionFile: string;
  version: string;
  skills?: LoadedSkills;
  /** Another transport than the stdio of this process (for tests). */
  transport?: Transport;
  onError?(error: Error): void;
}

/** The actions, each passed on to the app that runs now. */
export function remoteSource(connectionFile: string): ActionSource & { close(): Promise<void> } {
  let current: { url: string; token: string; client: Client } | null = null;
  const drop = async () => { const old = current; current = null; await old?.client.close().catch(() => {}); };

  async function client(): Promise<Client> {
    let found: { url?: unknown; token?: unknown };
    try { found = JSON.parse(await readFile(connectionFile, 'utf8')); } catch { await drop(); throw new Error(NOT_RUNNING); }
    if (typeof found.url !== 'string' || typeof found.token !== 'string' || !/^http:\/\/127\.0\.0\.1:\d+\//.test(found.url)) { await drop(); throw new Error(NOT_RUNNING); }
    if (current && current.url === found.url && current.token === found.token) return current.client;
    await drop();
    const next = new Client({ name: 'dmn-workbench-bridge', version: '1.0.0' }, { versionNegotiation: { mode: 'auto' } });
    try {
      await next.connect(new StreamableHTTPClientTransport(new URL(found.url), { requestInit: { headers: { Authorization: `Bearer ${found.token}` } } }));
    } catch {
      // the file is from an app that was stopped hard, or the app starts again at this moment
      await next.close().catch(() => {});
      throw new Error(NOT_RUNNING);
    }
    current = { url: found.url, token: found.token, client: next };
    return next;
  }

  async function run(name: string, input: unknown): Promise<unknown> {
    const remote = await client();
    let result;
    try { result = await remote.callTool({ name, arguments: (input ?? {}) as Record<string, unknown> }); } catch (error) {
      await drop();
      throw new Error(`${NOT_RUNNING} (${error instanceof Error ? error.message : String(error)})`);
    }
    const text = (result.content as { type: string; text?: string }[] | undefined)?.find(part => part.type === 'text')?.text ?? '';
    if (result.isError) throw new Error(text || 'The action failed.');
    if (result.structuredContent !== undefined) return result.structuredContent;
    try { return JSON.parse(text); } catch { return text; }
  }

  return {
    actionList: ACTIONS.map(action => ({ ...action, run: (input?: unknown) => run(action.name, input) })) as Action[],
    close: drop,
  };
}

/** Serve MCP over stdio. The answers go to the output of this process, so nothing else may write there. */
export function serveBridge({ connectionFile, version, skills, transport, onError }: BridgeOptions): StdioServerHandle {
  const workbench = remoteSource(connectionFile);
  const handle = serveStdio(context => buildServer({ workbench, version, skills }, context.era), { ...(transport ? { transport } : {}), onerror: onError });
  return { async close() { await handle.close(); await workbench.close(); } };
}
