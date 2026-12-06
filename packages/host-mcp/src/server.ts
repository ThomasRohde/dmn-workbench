/**
 * The MCP server of DMN Workbench, for a host without an assistant of its own (the desktop app).
 * An MCP client (an AI assistant that the user already has) connects to it and works on the model that is open.
 *
 * What it gives, from the 2026-07-28 revision of MCP (clients of the 2025 revisions are served too):
 *   - tools:      one for each action of the host core, with the same name, description and input schema as the
 *                 Copilot canvas has. Each has annotations (reads only, or makes a proposal) and a structured result.
 *   - resources:  the files of the open model, as they are in the workbench now. A client can listen for changes.
 *   - prompts:    ready-made requests (see prompts.ts).
 *   - instructions: the rules for an assistant, sent with the description of the server.
 * Not used, on purpose: a question to the user through the client (elicitation) for Accept or Reject. The user
 * accepts a proposal in the workbench, where the change shows as a diff with the test results.
 *
 * The server listens on the loopback address only. Each request needs the secret token of the host, and a
 * request from a web page of another origin is refused. A host can let its user switch the token off
 * (`withoutToken`): then a program of this computer needs no token, and every web page is refused.
 */
import { createServer, type IncomingMessage, type Server as HttpServer, type ServerResponse } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { localhostHostValidation, localhostOriginValidation, toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHandler, fromJsonSchema, McpServer, ResourceTemplate, type CallToolResult } from '@modelcontextprotocol/server';
import type { Action } from '@dmn-workbench/host-core';
import { ANNOTATIONS, titleOf } from './annotations';
import { PROMPTS, type PromptInfo } from './prompts';
import { attachSkills, skillInstructions, type LoadedSkills } from './skills';

/** The part of a running workbench that the MCP server needs. */
export interface ActionSource {
  actionList: Action[];
  /** Multi-editor hosts address file resources by editorId. */
  scopedResources?: boolean;
  onPageState?(listener: () => void): () => void;
}

export interface McpOptions {
  workbench: ActionSource;
  /** The version of the host, shown to the client. */
  version: string;
  icons?: { src: string; mimeType?: string; sizes?: string[] }[];
  /** The secret that a client must send: `Authorization: Bearer <token>`. */
  token: string;
  /**
   * True: a request with no `Authorization` header is served too, when it does not come from a browser.
   * Asked for each request, so the user can change it while the server runs. A request with a wrong token
   * is refused as before.
   */
  withoutToken?: () => boolean;
  /** 0 takes a free port. */
  port?: number;
  /** The rules for an assistant. A client gets them with the description of the server. */
  instructions?: string;
  prompts?: PromptInfo[];
  /** The skills (see skills.ts): the server gives them to the client, and its rules name them. */
  skills?: LoadedSkills;
  /** Add more to each new server. */
  extend?(server: McpServer): void | Promise<void>;
  onError?(error: Error): void;
}

export interface McpEndpoint {
  /** For example http://127.0.0.1:53124/mcp */
  url: string;
  port: number;
  close(): Promise<void>;
}

export const MCP_PATH = '/mcp';
const NOTE_DELAY_MS = 100;
export const SERVER_NAME = 'dmn-workbench';
/** The files of the open model, as resources. */
export const RESOURCES = [
  { name: 'model', uri: 'dmn-workbench://open/model.dmn', title: 'The open DMN model', description: 'The DMN 1.6 XML of the model that is open in DMN Workbench, with the changes that are not saved.', mimeType: 'application/xml', field: 'dmn' },
  { name: 'tests', uri: 'dmn-workbench://open/tests.yaml', title: 'The test cases of the open model', description: 'The tests file (YAML) of the open model, with the changes that are not saved.', mimeType: 'application/yaml', field: 'tests' },
  { name: 'wizard-sidecar', uri: 'dmn-workbench://open/wizard.yaml', title: 'The wizard sidecar of the open model', description: 'The wizard sidecar (YAML) of the open model, with the changes that are not saved. Empty when the model has no sidecar.', mimeType: 'application/yaml', field: 'sidecar' },
] as const;

export const DEFAULT_INSTRUCTIONS = [
  'DMN Workbench is a desktop program for DMN decision models. These tools work on the model that the user has open there, with the changes that are not saved.',
  'Read first: call get_model_summary before anything else, then get_element or get_rule for the part that you work on.',
  'You never change the model directly. Use the proposal tools the server offers. The user sees each proposal in DMN Workbench and accepts or rejects it there. Only one proposal waits at a time, so wait for the user (get_proposal_status) before the next one.',
  'Do not edit the .dmn, .tests.yaml or .wizard.yaml file of the open model on disk.',
  'Check your work: the answer of a proposal lists the problems and the test results of the proposed model. Use analyze_table for a table that you wrote.',
].join('\n');

/** Compares the hashes, which have one length: so the time does not tell the length of the token, or how much of it was right. */
const digest = (text: string) => createHash('sha256').update(text).digest();
const sameToken = (given: string, wanted: string) => timingSafeEqual(digest(given), digest(wanted));
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** One action as the result of a tool call: the JSON as text, and as a structured value when it is an object. */
export function toolResult(value: unknown): CallToolResult {
  const result: CallToolResult = { content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value ?? null, null, 1) }] };
  if (value && typeof value === 'object' && !Array.isArray(value)) result.structuredContent = value as Record<string, unknown>;
  return result;
}

/** A new MCP server with the tools, the resources and the prompts. The library asks for one for each request. */
export async function buildServer({ workbench, version, instructions = DEFAULT_INSTRUCTIONS, skills, extend, icons, prompts = PROMPTS }: Pick<McpOptions, 'workbench' | 'version' | 'instructions' | 'skills' | 'extend' | 'icons' | 'prompts'>, era: 'legacy' | 'modern' = 'modern'): Promise<McpServer> {
  // Change notes for a resource go over `subscriptions/listen` of the 2026 revision. A client of a 2025 revision is
  // served one request at a time, with nothing that stays open, so it is not told that it can subscribe.
  const rules = skills?.skills.length ? instructions + '\n\n' + skillInstructions(skills.skills) : instructions;
  const server = new McpServer({ name: SERVER_NAME, title: 'DMN Workbench', version, icons }, { instructions: rules, capabilities: era === 'modern' && !workbench.scopedResources ? { resources: { subscribe: true } } : {} });
  const byName = new Map(workbench.actionList.map(action => [action.name, action]));

  for (const action of workbench.actionList) {
    const run = async (input?: unknown): Promise<CallToolResult> => {
      try { return toolResult(await action.run(input ?? {})); } catch (error) { return { isError: true, content: [{ type: 'text', text: messageOf(error) }] }; }
    };
    const config = { title: titleOf(action.name), description: action.description, annotations: ANNOTATIONS[action.name], _meta: { 'dmn-workbench/group': action.group } };
    if (action.inputSchema) server.registerTool(action.name, { ...config, inputSchema: fromJsonSchema<Record<string, unknown>>(action.inputSchema as never) }, args => run(args));
    else server.registerTool(action.name, config, () => run());
  }

  const files = byName.get('get_model_xml');
  if (files) for (const resource of RESOURCES) {
    const metadata = { title: resource.title, description: resource.description, mimeType: resource.mimeType };
    const read = async (uri: URL, input: Record<string, unknown>) => {
      const all = await files.run(input) as Record<string, unknown>;
      return { contents: [{ uri: uri.href, mimeType: resource.mimeType, text: typeof all[resource.field] === 'string' ? all[resource.field] as string : '' }] };
    };
    if (workbench.scopedResources) {
      const template = new ResourceTemplate(resource.uri.replace('/open/', '/open/{editorId}/'), { list: undefined });
      server.registerResource(resource.name, template, metadata, (uri, { editorId }) => read(uri, { editorId }));
    } else server.registerResource(resource.name, resource.uri, metadata, uri => read(uri, {}));
  }

  for (const prompt of prompts) {
    const messages = (args: Record<string, string>) => ({ messages: [{ role: 'user' as const, content: { type: 'text' as const, text: prompt.text(args) } }] });
    if (!prompt.args.length) { server.registerPrompt(prompt.name, { title: prompt.title, description: prompt.description }, () => messages({})); continue; }
    const argsSchema = fromJsonSchema<Record<string, string>>({
      type: 'object',
      properties: Object.fromEntries(prompt.args.map(arg => [arg.name, { type: 'string', description: arg.description }])),
      required: prompt.args.filter(arg => arg.required).map(arg => arg.name),
    });
    server.registerPrompt(prompt.name, { title: prompt.title, description: prompt.description, argsSchema }, args => messages(args ?? {}));
  }

  if (skills) attachSkills(server, skills);
  await extend?.(server);
  return server;
}

/** Start the MCP server on the loopback address. */
export async function startMcpServer(options: McpOptions): Promise<McpEndpoint> {
  const { workbench, token, port = 0, onError } = options;
  if (token.length < 16) throw new Error('The token of the MCP server must have 16 characters or more.');
  const handler = createMcpHandler(context => buildServer(options, context.era), { onerror: onError });
  const serve = toNodeHandler(handler, { onerror: onError });
  const validHost = localhostHostValidation();
  const validOrigin = localhostOriginValidation();

  const http: HttpServer = createServer((req: IncomingMessage, res: ServerResponse) => {
    void (async () => {
      try {
        // the guards answer 403 themselves
        if (!validHost(req, res) || !validOrigin(req, res)) return;
        const path = (req.url ?? '').split('?')[0];
        if (path !== MCP_PATH) { res.writeHead(404, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'Not found. The MCP server is at ' + MCP_PATH })); return; }
        const header = String(req.headers.authorization ?? '');
        const given = /^Bearer (.+)$/i.exec(header)?.[1] ?? '';
        const open = !header && options.withoutToken?.() === true;
        // Without a token, the token no longer keeps a web page of this computer out (a page of another origin is
        // refused above). A browser says who asks (`Origin`, `Sec-Fetch-Site`), and a program does not: so a
        // request that a browser made is refused.
        if (open && (req.headers.origin !== undefined || req.headers['sec-fetch-site'] !== undefined)) { res.writeHead(403, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'Without a token, the MCP server does not answer a web page.' })); return; }
        if (!open && !sameToken(given, token)) { res.writeHead(401, { 'content-type': 'application/json', 'www-authenticate': 'Bearer realm="DMN Workbench"' }).end(JSON.stringify({ error: 'The token is missing or wrong. Copy the configuration again from DMN Workbench.' })); return; }
        await serve(req, res);
      } catch (error) {
        onError?.(error instanceof Error ? error : new Error(String(error)));
        if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'The MCP server failed.' }));
      }
    })();
  });
  await new Promise<void>((done, failed) => { http.once('error', failed); http.listen(port, '127.0.0.1', () => { http.off('error', failed); done(); }); });

  // a client that listens gets a note when the page reports a change of the open model
  // (the page reports each change, also of the selection: the notes of a burst go out as one)
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = workbench.onPageState?.(() => {
    if (timer) return;
    timer = setTimeout(() => { timer = undefined; for (const resource of RESOURCES) handler.notify.resourceUpdated(resource.uri); }, NOTE_DELAY_MS);
  });
  const used = (http.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${used}${MCP_PATH}`,
    port: used,
    async close() {
      stop?.();
      if (timer) clearTimeout(timer);
      await handler.close().catch(() => {});
      await new Promise<void>(done => { http.close(() => done()); http.closeAllConnections?.(); });
    },
  };
}
