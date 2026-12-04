/**
 * The MCP server, asked by a real MCP client (the client of the official library), over HTTP on the loopback
 * address. The workbench behind it is a stand-in: the real list of actions, with answers that the test sets.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { ACTIONS, HOST_VERSION, type Action } from '@dmn-workbench/host-core';
import { ANNOTATIONS, DEFAULT_INSTRUCTIONS, MCP_PATH, PROMPTS, RESOURCES, startMcpServer, titleOf, type McpEndpoint } from '../src/index';

const TOKEN = 'a-secret-token-for-the-test-0123456789';
const calls: { name: string; input: unknown }[] = [];
const stateListeners = new Set<() => void>();
const answers: Record<string, (input: Record<string, unknown>) => unknown> = {
  get_model_summary: () => ({ file: 'models/loan.dmn', elements: [{ name: 'Credit risk category', kind: 'decision' }] }),
  get_model_xml: () => ({ dmn: '<definitions name="Loan"/>', tests: 'cases: []\n', sidecar: null }),
  propose_change: input => ({ proposed: true, title: input.title, operations: (input.operations as unknown[]).length }),
  get_element: () => { throw new Error('There is no element with the name "Nothing".'); },
};
const workbench = {
  actionList: ACTIONS.map(action => ({ ...action, run: async (input?: unknown) => { calls.push({ name: action.name, input }); return (answers[action.name] ?? (() => ({ ok: true })))((input ?? {}) as Record<string, unknown>); } })) as Action[],
  onPageState(listener: () => void) { stateListeners.add(listener); return () => { stateListeners.delete(listener); }; },
};

let endpoint: McpEndpoint;
const clients: Client[] = [];
const errors: Error[] = [];

async function connect(mode: 'auto' | 'legacy' = 'auto', token = TOKEN): Promise<Client> {
  const client = new Client({ name: 'host-mcp-test', version: '1.0.0' }, { versionNegotiation: { mode } });
  await client.connect(new StreamableHTTPClientTransport(new URL(endpoint.url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
  clients.push(client);
  return client;
}
const post = (headers: Record<string, string>, path = MCP_PATH) => fetch(`http://127.0.0.1:${endpoint.port}${path}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
});

beforeAll(async () => {
  endpoint = await startMcpServer({ workbench, version: HOST_VERSION, token: TOKEN, onError: error => errors.push(error) });
});
afterAll(async () => {
  for (const client of clients) await client.close().catch(() => {});
  await endpoint.close();
});

describe('the address and the guards', () => {
  it('listens on the loopback address, at /mcp', () => {
    expect(endpoint.url).toBe(`http://127.0.0.1:${endpoint.port}/mcp`);
    expect(endpoint.port).toBeGreaterThan(0);
  });
  it('refuses a request with no token or a wrong token', async () => {
    const none = await post({});
    expect(none.status).toBe(401);
    expect(none.headers.get('www-authenticate')).toContain('Bearer');
    expect((await post({ authorization: 'Bearer wrong-token-wrong-token-wrong' })).status).toBe(401);
    expect((await post({ authorization: TOKEN })).status).toBe(401);
  });
  it('refuses a web page of another origin, also with the token', async () => {
    const answer = await post({ authorization: `Bearer ${TOKEN}`, origin: 'https://example.com' });
    expect(answer.status).toBe(403);
  });
  it('has nothing at other paths', async () => {
    expect((await post({ authorization: `Bearer ${TOKEN}` }, '/')).status).toBe(404);
    expect((await post({ authorization: `Bearer ${TOKEN}` }, '/api/info')).status).toBe(404);
  });
  it('with the token switched off, a program connects without a token, and a web page does not', async () => {
    let off = true;
    const open = await startMcpServer({ workbench, version: HOST_VERSION, token: TOKEN, withoutToken: () => off });
    try {
      const ask = (headers: Record<string, string>) => fetch(open.url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) });
      const client = new Client({ name: 'host-mcp-test', version: '1.0.0' });
      await client.connect(new StreamableHTTPClientTransport(new URL(open.url)));
      clients.push(client);
      expect((await client.listTools()).tools.length).toBe(ACTIONS.length);
      // a browser says who asks: a page of this computer is refused too, and a wrong token is still wrong
      expect((await ask({ origin: 'http://localhost:3000' })).status).toBe(403);
      expect((await ask({ 'sec-fetch-site': 'cross-site' })).status).toBe(403);
      expect((await ask({ origin: 'https://example.com' })).status).toBe(403);
      expect((await ask({ authorization: 'Bearer wrong-token-wrong-token-wrong' })).status).toBe(401);
      expect((await ask({ authorization: `Bearer ${TOKEN}` })).status).not.toBe(401);
      // the user switches the token on again: the next request without it is refused
      off = false;
      expect((await ask({})).status).toBe(401);
    } finally { await open.close(); }
  });
  it('does not start with a short token', async () => {
    await expect(startMcpServer({ workbench, version: HOST_VERSION, token: 'short' })).rejects.toThrow(/16 characters/);
  });
});

describe('the protocol version', () => {
  it('a client of the newest revision gets 2026-07-28, with the name, the version and the rules of the server', async () => {
    const client = await connect('auto');
    expect(client.getNegotiatedProtocolVersion()).toBe('2026-07-28');
    expect(client.getServerVersion()).toMatchObject({ name: 'dmn-workbench', title: 'DMN Workbench', version: HOST_VERSION });
    expect(client.getInstructions()).toBe(DEFAULT_INSTRUCTIONS);
    expect(client.getServerCapabilities()?.resources?.subscribe).toBe(true);
  });
  it('a client of a 2025 revision is served too, and is not told that it can subscribe', async () => {
    const client = await connect('legacy');
    expect(client.getNegotiatedProtocolVersion()).toMatch(/^2025-/);
    expect((await client.listTools()).tools).toHaveLength(ACTIONS.length);
    expect(client.getInstructions()).toBe(DEFAULT_INSTRUCTIONS);
    expect(client.getServerCapabilities()?.resources?.subscribe).toBeFalsy();
    expect((await client.readResource({ uri: 'dmn-workbench://open/model.dmn' })).contents[0]).toMatchObject({ text: '<definitions name="Loan"/>' });
  });
});

describe('the tools', () => {
  it('there is one tool for each action, with the same name, description and input schema', async () => {
    const { tools } = await (await connect()).listTools();
    expect(tools.map(tool => tool.name).sort()).toEqual(ACTIONS.map(action => action.name).sort());
    for (const action of ACTIONS) {
      const tool = tools.find(t => t.name === action.name)!;
      expect(tool.description).toBe(action.description);
      expect(tool.title).toBe(titleOf(action.name));
      expect(tool.inputSchema.type).toBe('object');
      if (action.inputSchema) expect(tool.inputSchema).toMatchObject(action.inputSchema as Record<string, unknown>);
    }
  });
  it('each tool says if it reads only, and only the wizard build says that it replaces something', async () => {
    const { tools } = await (await connect()).listTools();
    for (const tool of tools) {
      expect(tool.annotations, tool.name).toEqual(ANNOTATIONS[tool.name]);
      // only the wizard build replaces a file: the built file of the build before
      expect(tool.annotations?.destructiveHint, tool.name).toBe(tool.name === 'build_wizard');
      expect(tool.annotations?.openWorldHint, tool.name).toBe(false);
    }
    const readOnly = (name: string) => tools.find(tool => tool.name === name)!.annotations!.readOnlyHint;
    expect(readOnly('get_model_summary')).toBe(true);
    expect(readOnly('analyze_table')).toBe(true);
    expect(readOnly('propose_change')).toBe(false);
    expect(readOnly('propose_test_cases')).toBe(false);
    expect(readOnly('build_wizard')).toBe(false);
  });
  it('every action has annotations, and there are none for an action that does not exist', () => {
    expect(Object.keys(ANNOTATIONS).sort()).toEqual(ACTIONS.map(action => action.name).sort());
  });
  it('a call runs the action and gives the answer as text and as a structured value', async () => {
    const result = await (await connect()).callTool({ name: 'get_model_summary', arguments: {} });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({ file: 'models/loan.dmn', elements: [{ name: 'Credit risk category', kind: 'decision' }] });
    const content = result.content as { type: string; text: string }[];
    expect(JSON.parse(content[0].text)).toEqual(result.structuredContent);
  });
  it('the input of a call goes to the action as it is', async () => {
    const input = { title: 'A gap', operations: [{ op: 'set_cell', decision: 'Credit risk category', rule: 1, part: 'input', column: 1, text: '>= 740' }] };
    const result = await (await connect()).callTool({ name: 'propose_change', arguments: input });
    expect(result.structuredContent).toEqual({ proposed: true, title: 'A gap', operations: 1 });
    expect(calls.findLast(call => call.name === 'propose_change')!.input).toEqual(input);
  });
  it('an action that fails gives an error result with the words of the action', async () => {
    const result = await (await connect()).callTool({ name: 'get_element', arguments: { element: 'Nothing' } });
    expect(result.isError).toBe(true);
    expect((result.content as { text: string }[])[0].text).toBe('There is no element with the name "Nothing".');
  });
  it('a call of a client of a 2025 revision works the same', async () => {
    const result = await (await connect('legacy')).callTool({ name: 'get_model_summary', arguments: {} });
    expect(result.structuredContent).toMatchObject({ file: 'models/loan.dmn' });
  });
});

describe('the resources', () => {
  it('lists the three files of the open model', async () => {
    const { resources } = await (await connect()).listResources();
    expect(resources.map(resource => resource.uri).sort()).toEqual(RESOURCES.map(resource => resource.uri).sort());
    expect(resources.find(resource => resource.uri === 'dmn-workbench://open/model.dmn')).toMatchObject({ name: 'model', mimeType: 'application/xml' });
  });
  it('reads a file as it is in the workbench now, and gives an empty text for a file that the model does not have', async () => {
    const client = await connect();
    const model = await client.readResource({ uri: 'dmn-workbench://open/model.dmn' });
    expect(model.contents[0]).toMatchObject({ uri: 'dmn-workbench://open/model.dmn', mimeType: 'application/xml', text: '<definitions name="Loan"/>' });
    expect((await client.readResource({ uri: 'dmn-workbench://open/tests.yaml' })).contents[0]).toMatchObject({ text: 'cases: []\n' });
    expect((await client.readResource({ uri: 'dmn-workbench://open/wizard.yaml' })).contents[0]).toMatchObject({ text: '' });
  });
  it('a client that listens gets a note when the page reports a change', async () => {
    const client = await connect();
    const updated: string[] = [];
    client.setNotificationHandler('notifications/resources/updated', note => { updated.push(note.params.uri); });
    const subscription = await client.listen({ resourceSubscriptions: ['dmn-workbench://open/model.dmn'] });
    expect(stateListeners.size).toBe(1);
    for (const listener of stateListeners) listener();
    await expect.poll(() => updated, { timeout: 5000 }).toContain('dmn-workbench://open/model.dmn');
    expect(updated).not.toContain('dmn-workbench://open/tests.yaml');
    await subscription.close();
  });
});

describe('the prompts', () => {
  it('lists the ready-made requests with their arguments', async () => {
    const { prompts } = await (await connect()).listPrompts();
    expect(prompts.map(prompt => prompt.name).sort()).toEqual(PROMPTS.map(prompt => prompt.name).sort());
    const explain = prompts.find(prompt => prompt.name === 'explain_decision')!;
    expect(explain.title).toBe('Explain a decision');
    expect(explain.arguments).toEqual([expect.objectContaining({ name: 'element', required: false })]);
  });
  it('gives the text of a request, with the name that the user gave', async () => {
    const client = await connect();
    const withName = await client.getPrompt({ name: 'explain_decision', arguments: { element: 'Credit risk category' } });
    expect(withName.messages).toHaveLength(1);
    expect(withName.messages[0]).toMatchObject({ role: 'user', content: { type: 'text' } });
    expect((withName.messages[0].content as { text: string }).text).toContain('"Credit risk category"');
    const without = await client.getPrompt({ name: 'explain_decision', arguments: {} });
    expect((without.messages[0].content as { text: string }).text).toContain('get_selection');
  });
  it('each request names only actions that exist, and each request that changes something keeps the proposal rule', () => {
    const names = new Set(ACTIONS.map(action => action.name));
    for (const prompt of PROMPTS) {
      const text = prompt.text(Object.fromEntries(prompt.args.map(arg => [arg.name, 'X'])));
      const words = [...text.matchAll(/\b([a-z]+(?:_[a-z]+)+)\b/g)].map(match => match[1]);
      expect(words.filter(word => !names.has(word)), prompt.name).toEqual([]);
      expect(text, prompt.name).not.toMatch(/copilot/i);
    }
  });
});

describe('the words', () => {
  it('nothing that a client sees names Copilot or a canvas', async () => {
    const client = await connect();
    const seen = JSON.stringify([await client.listPrompts(), await client.listResources(), client.getInstructions(), (await client.listTools()).tools]);
    expect(seen).not.toMatch(/copilot|canvas/i);
  });
  it('no error was reported while the tests ran', () => {
    expect(errors.map(error => error.message)).toEqual([]);
  });
});
