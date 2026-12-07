/**
 * The skills over MCP: the six skills of the plugin that fit every host, and the edition of the skill
 * `dmn-workbench` for an MCP client. A real client reads them through the Skills extension and through the tool.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { SkillsClient } from '@modelcontextprotocol/client/ext/skills';
import { ACTIONS, HOST_VERSION, type Action } from '@dmn-workbench/host-core';
import { DEFAULT_INSTRUCTIONS, PROMPTS, READ_SKILL, RESOURCES, loadSkills, startMcpServer, type LoadedSkills, type McpEndpoint } from '../src/index';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const PLACES = [resolve(root, 'plugin/skills'), resolve(here, '../skills')];
const TOKEN = 'a-secret-token-for-the-test-0123456789';
const NAMES = ['dmn-modeling', 'dmn-tests', 'dmn-workbench', 'executive-description', 'feel', 'policy-to-dmn', 'wizard-sidecar'];
const read = (path: string) => readFileSync(resolve(root, path), 'utf8').replace(/\r\n/g, '\n');
const workbench = { actionList: ACTIONS.map(action => ({ ...action, run: async () => ({ ok: true }) })) as Action[] };

let loaded: LoadedSkills;
let endpoint: McpEndpoint;
const clients: Client[] = [];
async function connect(mode: 'auto' | 'legacy' = 'auto'): Promise<Client> {
  const client = new Client({ name: 'host-mcp-test', version: '1.0.0' }, { versionNegotiation: { mode } });
  await client.connect(new StreamableHTTPClientTransport(new URL(endpoint.url), { requestInit: { headers: { Authorization: `Bearer ${TOKEN}` } } }));
  clients.push(client);
  return client;
}

beforeAll(async () => {
  loaded = await loadSkills(PLACES);
  endpoint = await startMcpServer({ workbench, version: HOST_VERSION, token: TOKEN, skills: loaded });
});
afterAll(async () => {
  for (const client of clients) await client.close().catch(() => {});
  await endpoint.close();
});

describe('the skills that the server reads', () => {
  it('there are the seven skills, each with its description', () => {
    expect(loaded.skills.map(skill => skill.name)).toEqual(NAMES);
    for (const skill of loaded.skills) {
      expect(skill.description).toMatch(/^Use when /);
      expect(skill.body).toMatch(/^# /);
      expect(skill.body).not.toMatch(/^---/);
    }
  });
  it('six are the skills of the plugin, and dmn-workbench is the edition for an MCP client', () => {
    for (const name of NAMES.filter(n => n !== 'dmn-workbench')) expect(read(`plugin/skills/${name}/SKILL.md`)).toContain(loaded.skills.find(skill => skill.name === name)!.body);
    const own = loaded.skills.find(skill => skill.name === 'dmn-workbench')!;
    expect(read('packages/host-mcp/skills/dmn-workbench/SKILL.md')).toContain(own.body);
    expect(read('plugin/skills/dmn-workbench/SKILL.md')).not.toContain(own.body);
  });
  it('no skill for an MCP client speaks of Copilot or of a canvas', () => {
    for (const skill of loaded.skills) expect(skill.description + skill.body, skill.name).not.toMatch(/copilot|canvas/i);
  });
  it('a folder alone gives its skills; a later folder replaces a skill with the same name', async () => {
    const plugin = await loadSkills([PLACES[0]]);
    expect(plugin.skills.map(skill => skill.name)).toEqual(NAMES);
    expect(plugin.skills.find(skill => skill.name === 'dmn-workbench')!.body).toMatch(/canvas/);
    expect((await loadSkills([PLACES[1]])).skills.map(skill => skill.name)).toEqual(['dmn-workbench']);
  });
});

describe('the edition of dmn-workbench for an MCP client', () => {
  const text = read('packages/host-mcp/skills/dmn-workbench/SKILL.md');
  const plugin = read('plugin/skills/dmn-workbench/SKILL.md');
  const part = (source: string, from: string, to: string) => source.slice(source.indexOf(from), source.indexOf(to));
  it('names every action, and only actions, operations and tools that exist', () => {
    expect(ACTIONS.map(action => action.name).filter(name => !text.includes('`' + name + '`'))).toEqual([]);
    const words = new Set([...text.matchAll(/`([a-z]+(?:_[a-z]+)+)`/g)].map(match => match[1]));
    const known = new Set([...ACTIONS.map(action => action.name), READ_SKILL]);
    const sources = ['proposals.ts', 'copilot/ops.ts', 'imports/ops.ts', 'wizard/sidecar-edit.ts'].map(file => read('packages/workbench/src/' + file)).join('\n');
    expect([...words].filter(word => !known.has(word) && !sources.includes(`'${word}'`))).toEqual([]);
  });
  it('has the same text about proposals as the skill of the plugin', () => {
    const own = part(text, '## propose_change', '## Ready-made requests');
    expect(own.length).toBeGreaterThan(2000);
    expect(own).toBe(part(plugin, '## propose_change', '## Requests from the canvas'));
  });
  it('has the same list of actions as the skill of the plugin', () => {
    const neutral = (source: string) => part(source, '### Read', '## propose_change').replace(/the canvas/g, 'the workbench');
    expect(neutral(text)).toBe(neutral(plugin));
  });
  it('names the prompts and the resources that the server has', () => {
    for (const resource of RESOURCES) expect(text).toContain('`' + resource.uri + '`');
    expect(text).toContain(`"${PROMPTS.find(prompt => prompt.name === 'explain_decision')!.title}"`);
    expect(text).toContain(`"${PROMPTS.find(prompt => prompt.name === 'find_gaps')!.title}"`);
  });
});

describe('a client that knows the Skills extension', () => {
  it('lists the seven skills and reads each one, with a checked digest', async () => {
    const skills = new SkillsClient(await connect());
    expect(skills.supported).toBe(true);
    const listing = await skills.list();
    expect(listing.invalid).toEqual([]);
    expect(listing.skills.map(entry => entry.frontmatter.name).sort()).toEqual(NAMES);
    for (const entry of listing.skills) {
      const file = await skills.read(entry);
      expect(file.verified).toBe(true);
      const mine = loaded.skills.find(skill => skill.name === entry.frontmatter.name)!;
      expect(entry.frontmatter.description).toBe(mine.description);
      expect(file.body!.replace(/\r\n/g, '\n').trim()).toBe(mine.body.trim());
    }
  });
});

describe('every other client', () => {
  it('has the tool read_skill next to the tools of the actions', async () => {
    const { tools } = await (await connect('legacy')).listTools();
    expect(tools.map(tool => tool.name).sort()).toEqual([...ACTIONS.map(action => action.name), READ_SKILL].sort());
    const tool = tools.find(t => t.name === READ_SKILL)!;
    expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    expect((tool.inputSchema.properties as { name: { enum: string[] } }).name.enum).toEqual(NAMES);
    for (const name of NAMES) expect(tool.description).toContain(`- ${name}: Use when `);
  });
  it('reads a skill with the tool', async () => {
    const client = await connect('legacy');
    for (const skill of loaded.skills) {
      const result = await client.callTool({ name: READ_SKILL, arguments: { name: skill.name } });
      expect(result.isError).toBeFalsy();
      expect((result.content as { text: string }[])[0].text).toBe(skill.body);
    }
  });
  it('a name that is no skill is refused', async () => {
    const result = await (await connect()).callTool({ name: READ_SKILL, arguments: { name: 'nothing' } });
    expect(result.isError).toBe(true);
  });
  it('the rules of the server say which skill is for what', async () => {
    const rules = (await connect()).getInstructions()!;
    expect(rules.startsWith(DEFAULT_INSTRUCTIONS)).toBe(true);
    for (const skill of loaded.skills) expect(rules).toContain(`- ${skill.name}: ${skill.description}`);
    expect(rules).not.toMatch(/copilot|canvas/i);
  });
});

describe('a server without skills', () => {
  it('has no tool read_skill and does not declare the extension', async () => {
    const plain = await startMcpServer({ workbench, version: HOST_VERSION, token: TOKEN });
    const client = new Client({ name: 'host-mcp-test', version: '1.0.0' }, { versionNegotiation: { mode: 'auto' } });
    try {
      await client.connect(new StreamableHTTPClientTransport(new URL(plain.url), { requestInit: { headers: { Authorization: `Bearer ${TOKEN}` } } }));
      expect((await client.listTools()).tools.map(tool => tool.name)).not.toContain(READ_SKILL);
      expect(new SkillsClient(client).supported).toBe(false);
      expect(client.getInstructions()).toBe(DEFAULT_INSTRUCTIONS);
    } finally { await client.close().catch(() => {}); await plain.close(); }
  });
});
