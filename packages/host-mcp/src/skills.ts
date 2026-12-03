/**
 * The skills of DMN Workbench, for an MCP client. A skill is a folder with a file SKILL.md: a guide that says
 * to an assistant how to do one kind of work (drive the workbench, model in DMN, write FEEL, write tests,
 * write a wizard sidecar).
 *
 * A client gets them in two ways:
 *   - the Skills extension of MCP (`io.modelcontextprotocol/skills`, SEP-2640): a client that knows it lists the
 *     skills and loads the one that fits, as it does with skills on disk;
 *   - the tool `read_skill`, for every other client. The rules of the server list the skills, so the assistant
 *     knows when to read which one.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fromJsonSchema, type McpServer } from '@modelcontextprotocol/server';
import { memorySkillFiles, SkillsExtension, type SkillCatalog } from '@modelcontextprotocol/server/ext/skills';

export interface SkillInfo {
  name: string;
  /** When to use the skill: the description of its SKILL.md. */
  description: string;
  /** The guide, without the head with the name and the description. */
  body: string;
}
export interface LoadedSkills {
  skills: SkillInfo[];
  catalog: SkillCatalog;
}

export const READ_SKILL = 'read_skill';
const HEAD = /^---\r?\nname: (.+)\r?\ndescription: (.+)\r?\n---\r?\n/;

async function filesOf(dir: string, prefix = ''): Promise<Record<string, Uint8Array>> {
  const found: Record<string, Uint8Array> = {};
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) Object.assign(found, await filesOf(join(dir, entry.name), `${prefix}${entry.name}/`));
    else if (entry.isFile()) found[prefix + entry.name] = await readFile(join(dir, entry.name));
  }
  return found;
}

/**
 * Read the skills of one or more folders of skill folders. A skill of a later folder takes the place of a skill
 * with the same name of a folder before it: so a host can give its own edition of one skill.
 */
export async function loadSkills(places: string[]): Promise<LoadedSkills> {
  const bySkill = new Map<string, Record<string, Uint8Array>>();
  for (const place of places) {
    for (const entry of await readdir(place, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const files = await filesOf(join(place, entry.name));
      if (files['SKILL.md']) bySkill.set(entry.name, files);
    }
  }
  const names = [...bySkill.keys()].sort();
  const all: Record<string, Uint8Array> = {};
  const skills: SkillInfo[] = [];
  for (const name of names) {
    const files = bySkill.get(name)!;
    for (const [path, bytes] of Object.entries(files)) all[`${name}/${path}`] = bytes;
    const text = Buffer.from(files['SKILL.md']).toString('utf8');
    const head = HEAD.exec(text);
    if (!head || head[1].trim() !== name) throw new Error(`The skill "${name}" must start with its name and its description.`);
    skills.push({ name, description: head[2].trim(), body: text.slice(head[0].length).replace(/\r\n/g, '\n').trim() + '\n' });
  }
  // strict: a skill with a fault stops the start, it is not left out in silence
  const catalog = await SkillsExtension.load(memorySkillFiles(all), { strict: true });
  return { skills, catalog };
}

/** The part of the rules of the server that names the skills. */
export function skillInstructions(skills: SkillInfo[]): string {
  if (!skills.length) return '';
  return ['Guides (skills). Read the guide that fits with the tool read_skill before you do that kind of work:', ...skills.map(skill => `- ${skill.name}: ${skill.description}`)].join('\n');
}

/** Add the skills to a server: the Skills extension, and the tool for clients that do not know it. */
export function attachSkills(server: McpServer, { skills, catalog }: LoadedSkills): void {
  if (!skills.length) return;
  catalog.attach(server);
  const byName = new Map(skills.map(skill => [skill.name, skill]));
  server.registerTool(READ_SKILL, {
    title: 'Read skill',
    description: 'Read one of the guides (skills) of DMN Workbench. Read the guide that fits before you do that kind of work:\n' + skills.map(skill => `- ${skill.name}: ${skill.description}`).join('\n'),
    inputSchema: fromJsonSchema<{ name: string }>({ type: 'object', properties: { name: { type: 'string', enum: skills.map(skill => skill.name), description: 'The name of the skill.' } }, required: ['name'] }),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: { 'dmn-workbench/group': 'Explain' },
  }, args => {
    const skill = byName.get(args.name);
    if (!skill) return { isError: true, content: [{ type: 'text', text: `There is no skill with that name. The skills are: ${skills.map(s => s.name).join(', ')}.` }] };
    return { content: [{ type: 'text', text: skill.body }] };
  });
}
