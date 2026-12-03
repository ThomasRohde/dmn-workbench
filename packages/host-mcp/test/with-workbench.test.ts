/**
 * The MCP server on a real workbench of the host core (no page is open): the two parts fit together.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { ACTIONS, HOST_VERSION, cleanRoot, startWorkbench, type Workbench } from '@dmn-workbench/host-core';
import { startMcpServer, type McpEndpoint } from '../src/index';

const TOKEN = 'the-token-of-the-desktop-app-0123456789';
let workspace = '';
let ui = '';
let bench: Workbench;
let endpoint: McpEndpoint;
let client: Client;

beforeAll(async () => {
  workspace = cleanRoot(mkdtempSync(join(tmpdir(), 'dmnwb-mcp-')));
  ui = cleanRoot(mkdtempSync(join(tmpdir(), 'dmnwb-mcp-ui-')));
  writeFileSync(join(workspace, 'loan.dmn'), '<definitions name="Loan" namespace="urn:loan"/>');
  writeFileSync(join(ui, 'index.html'), '<!doctype html><title>the UI</title>');
  bench = await startWorkbench({ root: workspace, uiDir: ui, compilerPlaces: [], assistantKind: 'mcp', pageWaitMs: 200 });
  endpoint = await startMcpServer({ workbench: bench, version: HOST_VERSION, token: TOKEN });
  client = new Client({ name: 'host-mcp-test', version: '1.0.0' }, { versionNegotiation: { mode: 'auto' } });
  await client.connect(new StreamableHTTPClientTransport(new URL(endpoint.url), { requestInit: { headers: { Authorization: `Bearer ${TOKEN}` } } }));
});
afterAll(async () => {
  await client?.close().catch(() => {});
  await endpoint?.close();
  bench?.close();
  for (const dir of [workspace, ui]) if (dir) rmSync(dir, { recursive: true, force: true });
});

describe('the MCP server on a workbench of the host core', () => {
  it('has its own port: the page server does not answer MCP, and the MCP server does not serve the page', async () => {
    expect(new URL(endpoint.url).port).not.toBe(new URL(bench.url).port);
    expect((await fetch(new URL('mcp', bench.url), { method: 'POST', body: '{}' })).status).toBe(404);
    expect((await fetch(`http://127.0.0.1:${endpoint.port}/api/info`, { headers: { authorization: `Bearer ${TOKEN}` } })).status).toBe(404);
  });
  it('gives every action of the workbench as a tool', async () => {
    expect((await client.listTools()).tools.map(tool => tool.name)).toEqual(ACTIONS.map(action => action.name));
  });
  it('an action that the host answers itself works with no page', async () => {
    const result = await client.callTool({ name: 'list_models', arguments: {} });
    expect(result.structuredContent).toEqual({ workspace, models: [{ path: 'loan.dmn', hasTests: false, hasSidecar: false }] });
  });
  it('an action that needs the page says in an error result that the page has not loaded', async () => {
    const result = await client.callTool({ name: 'get_model_summary', arguments: {} });
    expect(result.isError).toBe(true);
    expect((result.content as { text: string }[])[0].text).toContain('has not loaded');
    // the words are for a program with a window, not for a canvas
    expect((result.content as { text: string }[])[0].text).toContain('bring the window of DMN Workbench to the front');
    expect((result.content as { text: string }[])[0].text).not.toMatch(/canvas|tab/i);
  });
  it('a change that the page reports goes to a client that listens', async () => {
    const updated: string[] = [];
    client.setNotificationHandler('notifications/resources/updated', note => { updated.push(note.params.uri); });
    const subscription = await client.listen({ resourceSubscriptions: ['dmn-workbench://open/model.dmn', 'dmn-workbench://open/tests.yaml'] });
    expect(subscription.honoredFilter.resourceSubscriptions).toHaveLength(2);
    for (let i = 0; i < 3; i++) await fetch(bench.url + 'api/state', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ filePath: 'loan.dmn' }) });
    await expect.poll(() => updated.length, { timeout: 5000 }).toBeGreaterThanOrEqual(2);
    await new Promise(done => setTimeout(done, 300));
    // three reports in a burst give one note for each file
    expect(updated.sort()).toEqual(['dmn-workbench://open/model.dmn', 'dmn-workbench://open/tests.yaml']);
    await subscription.close();
  });
});
