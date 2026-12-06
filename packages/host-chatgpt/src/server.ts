import { readFile, lstat } from 'node:fs/promises';
import { basename, isAbsolute } from 'node:path';
import { type McpServer, ResourceTemplate } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import { ACTIONS } from '@dmn-workbench/host-core';
import { buildServer, DEFAULT_INSTRUCTIONS, PROMPTS, loadSkills, type ActionSource } from '@dmn-workbench/host-mcp';
import { fileURLToPath } from 'node:url';
import { Sessions } from './sessions';
import { readLoan } from './loan';
import { recentModels, rememberModel } from './storage';
import { browseModels, readModel, saveModel } from './local-models';
import { buildWizardFile, openWizardFile } from './wizard-file';
import { version } from '../package.json';
import workbenchIcon from '../../../plugin/extensions/dmn-workbench/icon.png';

const sessions = new Sessions();
const icons = [{ src: workbenchIcon, mimeType: 'image/png', sizes: ['64x64'] }];
const uri = 'ui://dmn-workbench/editor.html';
const mimeType = 'text/html;profile=mcp-app';
// An open server can outlive its installation directory when Desktop updates the plugin.
const editorHtml = await readFile(new URL('./editor.html', import.meta.url), 'utf8');
const readEditor = (requested: URL) => ({
  contents: [{ uri: requested.href, mimeType, text: editorHtml,
    _meta: { 'openai/ui': { preferredDisplayMode: 'fullscreen', availableDisplayModes: ['inline', 'fullscreen'] } } }],
});
const privateUI = { ui: { visibility: ['app'] } };
const result = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value ?? null) }] });
// Companions and the private page key are for the iframe. Keep them out of model-visible tool content.
const attachmentResult = (value: unknown) => ({ content: [], _meta: { 'dmn-workbench/attachment': value } });
const credentials = { editorId: z.string().uuid(), key: z.string().uuid() };

async function companion(modelPath: string, kind: 'tests' | 'wizard') {
  for (const ending of ['yaml', 'yml']) {
    const path = modelPath.slice(0, -4) + '.' + kind + '.' + ending;
    try {
      const stat = await lstat(path);
      if (!stat.isFile() || stat.size > 4_000_000) throw new Error('Companion must be a regular file under 4 MB.');
      return { path: basename(path), content: await readFile(path, 'utf8') };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  return null;
}

function extend(server: McpServer) {
  server.registerResource('editor', uri, { mimeType }, readEditor);
  // Existing sidebar entries retain their original resource URI across plugin upgrades.
  server.registerResource('previous-editor', new ResourceTemplate('ui://dmn-workbench/editor-{hash}.html', { list: undefined }), { mimeType },
    (requested, { hash }) => {
      if (typeof hash !== 'string' || !/^[0-9a-f]{12}$/.test(hash)) throw new Error('Unknown editor resource.');
      return readEditor(requested);
    });
  server.registerTool('open_dmn', {
    title: 'DMN Workbench', icons, description: 'Open the DMN file selected by the user in its workbench.',
    inputSchema: z.object({ file: z.object({ name: z.string(), resourceUri: z.string() }) }),
    _meta: { ui: { resourceUri: uri, visibility: ['app'] }, 'openai/ui': { entrypoints: [{ type: 'file', extensions: ['.dmn'] }] } },
  }, ({ file }) => result({ file: file.name }));
  server.registerTool('open_loan_workbench', {
    title: 'DMN Workbench', icons,
    description: 'Open the model chooser. When the user requests the Loan pre-approval example, set example to loan to open their saved practice copy.',
    inputSchema: z.object({ example: z.literal('loan').optional() }), annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: { ui: { resourceUri: uri }, 'openai/outputTemplate': uri, 'openai/ui': { entrypoints: [{ type: 'thread' }, { type: 'global' }] } },
  }, ({ example }) => result(example ? { model: 'Loan pre-approval', source: 'Local practice copy' } : { view: 'Model chooser' }));
  server.registerTool('recent_models', { inputSchema: z.object({}), _meta: privateUI },
    async () => attachmentResult(await recentModels()));
  server.registerTool('browse_models', { inputSchema: z.object({ folder: z.string().optional() }), _meta: privateUI },
    async ({ folder }) => attachmentResult(await browseModels(folder)));
  server.registerTool('attach_local_model', { inputSchema: z.object({ path: z.string() }), _meta: privateUI }, async ({ path }) => {
    const file = readModel(path);
    const [tests, wizard] = await Promise.all([companion(file.destination, 'tests'), companion(file.destination, 'wizard')]);
    return attachmentResult({ ...file, tests, wizard, ...sessions.open('local', file.destination) });
  });
  server.registerTool('remember_open_model', { inputSchema: z.object(credentials), _meta: privateUI }, async ({ editorId, key }) => {
    const editor = sessions.authenticate(editorId, key);
    if (editor.source !== 'loan' && editor.path) await rememberModel(editor.path);
    return result(true);
  });
  server.registerTool('save_local_model', {
    inputSchema: z.object({ ...credentials, content: z.string().max(4_000_000), etag: z.string() }), _meta: privateUI,
  }, async ({ editorId, key, content, etag }) => {
    const editor = sessions.authenticate(editorId, key);
    if (editor.source !== 'local' || !editor.path) throw new Error('Choose a local model before saving.');
    return result(await saveModel(editor.path, content, etag));
  });
  server.registerTool('attach_loan', {
    description: 'Attach a workbench page to the saved loan practice copy.', inputSchema: z.object({}), _meta: privateUI,
  }, async () => {
    const loan = await readLoan();
    return attachmentResult({ ...loan, ...sessions.open('loan', loan.destination) });
  });
  server.registerTool('save_loan', {
    description: 'Save the practice model when the user chooses Save.', _meta: privateUI,
    inputSchema: z.object({ ...credentials, content: z.string().max(4_000_000), etag: z.string() }),
  }, async ({ editorId, key, content, etag }) => {
    const editor = sessions.authenticate(editorId, key);
    if (editor.source !== 'loan' || !editor.path) throw new Error('This editor is attached to a different document.');
    return result(await saveModel(editor.path, content, etag));
  });

  server.registerTool('attach_editor', {
    description: 'Attach one workbench page to its local DMN file and read its companions.',
    inputSchema: z.object({}), _meta: privateUI,
  }, async (_args, ctx) => {
    const meta = z.object({ path: z.string() }).safeParse(ctx.mcpReq._meta?.['openai/resource']);
    const path = meta.success ? meta.data.path : undefined;
    if (!path || !isAbsolute(path) || !path.toLowerCase().endsWith('.dmn')) throw new Error('Open a local .dmn file in the ChatGPT desktop file viewer.');
    const [tests, wizard] = await Promise.all([companion(path, 'tests'), companion(path, 'wizard')]);
    return attachmentResult({ ...sessions.open('file', path), destination: path, model: basename(path), tests, wizard });
  });
  // The user builds the HTML file with the button of the Wizard view. The file comes from the saved model and sidecar.
  server.registerTool('build_wizard_file', { inputSchema: z.object(credentials), _meta: privateUI }, async ({ editorId, key }) => {
    const editor = sessions.authenticate(editorId, key);
    if (!editor.path) throw new Error('Choose a model before the build.');
    return result(await buildWizardFile(editor.path, editor.source === 'loan' ? (await readLoan()).wizard : undefined));
  });
  server.registerTool('open_wizard_file', { inputSchema: z.object(credentials), _meta: privateUI }, async ({ editorId, key }) => {
    const editor = sessions.authenticate(editorId, key);
    if (!editor.path) throw new Error('Choose a model first.');
    return result(await openWizardFile(editor.path));
  });
  server.registerTool('detach_editor', { inputSchema: z.object(credentials), _meta: privateUI },
    ({ editorId, key }) => { sessions.close(editorId, key); return result(true); });
  server.registerTool('next_request', { description: 'Wait for an action addressed to this editor.', inputSchema: z.object(credentials), _meta: privateUI },
    async ({ editorId, key }) => result(await sessions.next(editorId, key)));
  server.registerTool('answer_request', {
    description: 'Complete an action from this editor.', _meta: privateUI,
    inputSchema: z.object({ ...credentials, id: z.string(), value: z.unknown().optional(), error: z.string().optional() }),
  }, ({ editorId, key, id, value, error }) => {
    sessions.reply(editorId, key, id, value, error);
    return result(true);
  });
  server.registerTool('answer_workbench', {
    description: 'Return a short explanatory answer to the workbench Ask panel. Use the editorId and requestId from the Ask message.',
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    inputSchema: z.object({ editorId: z.string().uuid(), requestId: z.string().uuid(), text: z.string().min(1) }),
  }, async ({ editorId, requestId, text }) => result(await sessions.call(editorId, 'answer_workbench', { requestId, text })));

}
const unsupported = new Set(['open_file', 'list_models', 'create_model', 'build_wizard', 'preview_wizard', 'propose_test_cases']);
const companionOperations = new Set(['add_test_case', 'update_test_case', 'remove_test_case', 'set_sidecar', 'remove_sidecar']);
// Keep the shared DMN operation fields but advertise only operations this editor can save.
function modelOnlySchema(schema: Record<string, unknown>) {
  const copy = structuredClone(schema);
  type Node = { description?: string; properties?: Record<string, Node>; items?: Node; enum?: string[] };
  const fields = copy.properties as Record<string, Node>;
  delete fields.tests;
  delete fields.sidecar;
  const alternative = fields.alternatives.items!.properties!;
  delete alternative.tests;
  delete alternative.sidecar;
  fields.alternatives.description = 'Two to four DMN-only alternatives with a title and operations or DMN XML.';
  const op = fields.operations.items!.properties!.op;
  const supported = op.enum!.filter(name => !companionOperations.has(name));
  // Keep the readable rejection from checkModelProposal for a client sending an older operation.
  delete op.enum;
  op.description = 'DMN operation. Supported names: ' + supported.join(', ');
  fields.operations.description = 'Ordered edits to the selected DMN model.';
  return copy;
}

function checkModelProposal(input: Record<string, unknown>) {
  for (const draft of [input, ...(Array.isArray(input.alternatives) ? input.alternatives : [])]) {
    if (draft && ('tests' in draft || 'sidecar' in draft ||
      (Array.isArray(draft.operations) && draft.operations.some((op: { op?: string }) => companionOperations.has(op?.op ?? ''))))) {
      throw new Error('Tests and wizard companions are read-only. Propose DMN edits and describe companion changes in the chat.');
    }
  }
}

const workbench: ActionSource = {
  scopedResources: true,
  actionList: ACTIONS.filter(a => !unsupported.has(a.name)).map(action => {
    const schema = action.name === 'propose_change' ? modelOnlySchema(action.inputSchema!) : action.inputSchema ?? {};
    return { ...action,
      ...(action.name === 'propose_change' && { description: 'Propose DMN model edits for review. Use operations or DMN XML, including alternatives. Tests and wizard companions are read-only.' }),
      inputSchema: { ...schema, type: 'object',
        properties: { ...schema.properties as object, editorId: { type: 'string', description: 'The editorId supplied by the open workbench.' } },
        required: [...(schema.required as string[] ?? []), 'editorId'] },
      run: async input => {
        const { editorId, ...args } = input as Record<string, unknown>;
        if (action.name === 'propose_change') checkModelProposal(args);
        return sessions.call(String(editorId), action.name, args);
      },
    };
  }),
};
const skills = await loadSkills([fileURLToPath(new URL('./skills/', import.meta.url))]);
const prompts = PROMPTS.filter(prompt => ['explain_decision', 'why_failed', 'check_coverage'].includes(prompt.name));
const instructions = DEFAULT_INSTRUCTIONS
  + '\nUse the editorId supplied by the active workbench. Tests and wizard companions are read-only here. Suggest companion changes as text. Only the user saves.';
serveStdio(context => buildServer({ workbench, version, instructions, skills, extend, icons, prompts }, context.era));
