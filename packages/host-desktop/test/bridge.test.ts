/**
 * The bridge program (dist/bridge.cjs, built here when it is not there), started as an assistant starts it: as a command, with MCP
 * over stdio. Behind it is the MCP server of the app, here with a stand-in for the workbench.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { ACTIONS, HOST_VERSION, type Action } from '@dmn-workbench/host-core';
import { NOT_RUNNING, PROMPTS, RESOURCES, startMcpServer, type McpEndpoint } from '@dmn-workbench/host-mcp';

const here = dirname(fileURLToPath(import.meta.url));
const bridge = resolve(here, '../dist/bridge.cjs');
const TOKEN = 'ab'.repeat(32);
const calls: { name: string; input: unknown }[] = [];
const workbench = {
  actionList: ACTIONS.map(action => ({
    ...action,
    async run(input?: unknown) {
      calls.push({ name: action.name, input });
      if (action.name === 'get_element') throw new Error('There is no element with the name "Nothing".');
      if (action.name === 'get_model_xml') return { dmn: '<definitions name="Loan"/>', tests: 'cases: []\n', sidecar: null };
      return { ok: true, action: action.name };
    },
  })) as Action[],
};

let dir = '';
let connectionFile = '';
let endpoint: McpEndpoint | null = null;
let client: Client;
const writeConnection = (url: string, token = TOKEN) => writeFileSync(connectionFile, JSON.stringify({ url, token, version: HOST_VERSION, pid: 1, folder: null }));
const textOf = (result: { content?: unknown }) => (result.content as { text: string }[])[0].text;

beforeAll(async () => {
  // the bridge is a built file: build it here when it is not there, so that this test also runs alone
  if (!existsSync(bridge)) execFileSync(process.execPath, [resolve(here, '../build.mjs')], { cwd: resolve(here, '..'), stdio: 'inherit' });
  expect(existsSync(bridge), 'dist/bridge.cjs is there').toBe(true);
  dir = mkdtempSync(join(tmpdir(), 'dmnwb-bridge-'));
  connectionFile = join(dir, 'connection.json');
  // the assistant starts the bridge before the app runs
  client = new Client({ name: 'bridge-test', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [bridge, '--connection', connectionFile], stderr: 'pipe' }));
}, 30000);
afterAll(async () => {
  await client?.close().catch(() => {});
  await endpoint?.close();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe('the bridge, while the app does not run', () => {
  it('starts, and has the tools, the prompts, the resources and the rules', async () => {
    expect(client.getServerVersion()).toMatchObject({ name: 'dmn-workbench', version: HOST_VERSION });
    expect((await client.listTools()).tools.map(tool => tool.name).sort()).toEqual([...ACTIONS.map(action => action.name), 'read_skill'].sort());
    expect((await client.listPrompts()).prompts).toHaveLength(PROMPTS.length);
    expect((await client.listResources()).resources.map(resource => resource.uri)).toEqual(expect.arrayContaining(RESOURCES.map(resource => resource.uri)));
    expect(client.getInstructions()).toContain('read_skill');
    expect(client.getInstructions()).not.toMatch(/copilot|canvas/i);
  });
  it('an action says that the app does not run', async () => {
    const result = await client.callTool({ name: 'get_model_summary', arguments: {} });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe(NOT_RUNNING);
  });
  it('a skill can be read all the same', async () => {
    const result = await client.callTool({ name: 'read_skill', arguments: { name: 'feel' } });
    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toMatch(/^# /);
  });
});

describe('the bridge, while the app runs', () => {
  beforeAll(async () => {
    endpoint = await startMcpServer({ workbench, version: HOST_VERSION, token: TOKEN });
    writeConnection(endpoint.url);
  });
  it('passes an action on to the app, with its input, and gives the answer back', async () => {
    const input = { title: 'A gap', operations: [{ op: 'remove_rule', decision: 'Credit risk category', rule: 2 }] };
    const result = await client.callTool({ name: 'propose_change', arguments: input });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({ ok: true, action: 'propose_change' });
    expect(calls.at(-1)).toEqual({ name: 'propose_change', input });
  });
  it('gives the error of an action in the words of the action', async () => {
    const result = await client.callTool({ name: 'get_element', arguments: { element: 'Nothing' } });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe('There is no element with the name "Nothing".');
  });
  it('reads the open model as a resource', async () => {
    const model = await client.readResource({ uri: 'dmn-workbench://open/model.dmn' });
    expect(model.contents[0]).toMatchObject({ text: '<definitions name="Loan"/>' });
  });
  it('a wrong token in the file gives "does not run", and the right one works again', async () => {
    writeConnection(endpoint!.url, 'cd'.repeat(32));
    const refused = await client.callTool({ name: 'get_model_summary', arguments: {} });
    expect(refused.isError).toBe(true);
    expect(textOf(refused)).toContain('DMN Workbench does not run');
    writeConnection(endpoint!.url);
    expect((await client.callTool({ name: 'get_model_summary', arguments: {} })).isError).toBeFalsy();
  });
  it('an address that is not local is not used', async () => {
    writeConnection('http://example.com:80/mcp');
    expect(textOf(await client.callTool({ name: 'get_model_summary', arguments: {} }))).toBe(NOT_RUNNING);
    writeConnection(endpoint!.url);
  });
  it('finds the app again after a new start on another port', async () => {
    await endpoint!.close();
    endpoint = null;
    const stopped = await client.callTool({ name: 'get_model_summary', arguments: {} });
    expect(stopped.isError).toBe(true);
    expect(textOf(stopped)).toContain('DMN Workbench does not run');
    endpoint = await startMcpServer({ workbench, version: HOST_VERSION, token: TOKEN });
    writeConnection(endpoint.url);
    expect((await client.callTool({ name: 'get_model_summary', arguments: {} })).structuredContent).toEqual({ ok: true, action: 'get_model_summary' });
  });
});
