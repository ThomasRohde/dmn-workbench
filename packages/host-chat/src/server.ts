import { readFile, realpath, stat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join } from 'node:path';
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
import { buildWizardFile, openWizardFile, wizardImages } from './wizard-file';
import { openWizardPreview } from './wizard-preview';
import { fileTag } from '@dmn-workbench/host-core';
import { FolderWatch } from './watch';
import { exportFolderFile, folderIndex, folderModel, folderPath, openFolderExport, readFolderFile, removeFolderSidecar, writeFolderFile } from './folder';
import { version } from '../package.json';
import workbenchIcon from '../../../plugin/extensions/dmn-workbench/icon.png';
import { homedir } from 'node:os';

// Codex starts the server in the plugin folder ("cwd" in .mcp.json). Windows does not remove a folder that is the
// working folder of a process, so the app could not uninstall the plugin, or remove the old version after an
// upgrade, while the server ran. The server finds its own files from import.meta.url and takes only full paths from
// the user, so it does not need that working folder.
try { process.chdir(homedir()); } catch { /* keep the folder that the host gave */ }

const sessions = new Sessions();
// A file of an open folder changed on disk: each page with a model of that folder gets the name and the tag of the
// content now (null: the file is gone). The page knows the tags of what it read and wrote, and reads again when it differs.
const inFolder = (root: string) => sessions.open_editors().filter(editor => dirname(editor.path) === root);
/**
 * Tell one page. The queue of an editor has a limit, and a full queue throws at once (many files changed in one go):
 * the page is then told a moment later, with the tag that the file has at that time.
 */
async function tell(root: string, path: string, id: string, tries = 0): Promise<void> {
  if (!inFolder(root).some(editor => editor.id === id)) return;
  const etag = await readFile(join(root, path)).then(fileTag, () => null);
  try { await sessions.call(id, 'file_changed', { path, etag }); }
  catch (error) {
    if (tries < 20 && String(error).includes('The editor is busy')) setTimeout(() => void tell(root, path, id, tries + 1).catch(() => {}), 1000);
  }
}
const watch = new FolderWatch(async (root, path) => {
  for (const { id } of inFolder(root)) void tell(root, path, id).catch(() => {});
}, root => inFolder(root).length > 0);
/** Call when an editor has a model open: the path is the real path of the model. */
const watchFolderOf = async (path: string) => watch.add(await folderPath(path));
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
// File content and the private page key are for the iframe. Keep them out of model-visible tool content.
const attachmentResult = (value: unknown) => ({ content: [], _meta: { 'dmn-workbench/attachment': value } });
const credentials = { editorId: z.string().uuid(), key: z.string().uuid() };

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
    const attached = { ...file, ...sessions.open('local', file.destination) };
    await watchFolderOf(file.destination);
    return attachmentResult(attached);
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
    const attached = { ...loan, ...sessions.open('loan', loan.destination) };
    await watchFolderOf(loan.destination);
    return attachmentResult(attached);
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
    description: 'Attach one workbench page to its local DMN file.',
    inputSchema: z.object({}), _meta: privateUI,
  }, async (_args, ctx) => {
    const meta = z.object({ path: z.string() }).safeParse(ctx.mcpReq._meta?.['openai/resource']);
    const path = meta.success ? meta.data.path : undefined;
    if (!path || !isAbsolute(path) || !path.toLowerCase().endsWith('.dmn')) throw new Error('Open a local .dmn file in the ChatGPT desktop file viewer.');
    // the real path: the folder of the model is found by it, also for the watch of that folder
    const destination = await realpath(path);
    const attached = { ...sessions.open('file', destination), destination: path, model: basename(destination) };
    await watchFolderOf(destination);
    return attachmentResult(attached);
  });
  // The user builds the HTML file with the button of the Wizard view. The file comes from the saved model and sidecar.
  server.registerTool('build_wizard_file', { inputSchema: z.object(credentials), _meta: privateUI }, async ({ editorId, key }) => {
    const editor = sessions.authenticate(editorId, key);
    if (!editor.path) throw new Error('Choose a model before the build.');
    return result(await buildWizardFile(editor.path));
  });
  server.registerTool('open_wizard_file', { inputSchema: z.object(credentials), _meta: privateUI }, async ({ editorId, key }) => {
    const editor = sessions.authenticate(editorId, key);
    if (!editor.path) throw new Error('Choose a model first.');
    return result(await openWizardFile(editor.path));
  });
  // The files next to the open model: tests, wizard sidecar, imported models and export files (see folder.ts).
  const open = (editorId: string, key: string) => {
    const { path } = sessions.authenticate(editorId, key);
    if (!path) throw new Error('Choose a model first.');
    return path;
  };
  const name = z.string().min(1).max(260);
  server.registerTool('folder_index', { inputSchema: z.object(credentials), _meta: privateUI },
    async ({ editorId, key }) => attachmentResult(await folderIndex(open(editorId, key))));
  server.registerTool('folder_read', { inputSchema: z.object({ ...credentials, path: name }), _meta: privateUI },
    async ({ editorId, key, path }) => attachmentResult({ file: await readFolderFile(open(editorId, key), path) }));
  server.registerTool('folder_write', {
    inputSchema: z.object({ ...credentials, path: name, content: z.string().max(4_000_000), etag: z.string().nullable() }), _meta: privateUI,
  }, async ({ editorId, key, path, content, etag }) => result(await writeFolderFile(open(editorId, key), path, content, etag)));
  server.registerTool('folder_remove_sidecar', { inputSchema: z.object({ ...credentials, path: name, etag: z.string().nullable() }), _meta: privateUI },
    async ({ editorId, key, path, etag }) => result(await removeFolderSidecar(open(editorId, key), path, etag)));
  server.registerTool('folder_export', {
    inputSchema: z.object({ ...credentials, kind: z.string(), content: z.string().max(24_000_000) }), _meta: privateUI,
  }, async ({ editorId, key, kind, content }) => result(await exportFolderFile(open(editorId, key), kind, content)));
  server.registerTool('folder_open_export', { inputSchema: z.object({ ...credentials, path: name }), _meta: privateUI },
    async ({ editorId, key, path }) => result(await openFolderExport(open(editorId, key), path)));
  // The page opened another model of the folder (Go to, an imported model, a new model, open_file): the editor follows it.
  server.registerTool('follow_model', { inputSchema: z.object({ ...credentials, path: name }), _meta: privateUI }, async ({ editorId, key, path }) => {
    const editor = sessions.authenticate(editorId, key);
    const file = readModel(await folderModel(open(editorId, key), path));
    editor.source = 'local';
    editor.path = file.destination;
    await watchFolderOf(file.destination);
    return attachmentResult(file);
  });
  // The picture files of the sidecar for the live wizard of the Wizard view. Kept out of the content that the model sees.
  server.registerTool('folder_wizard_images', { inputSchema: z.object({ ...credentials, files: z.array(z.string().min(1).max(300)).max(64) }), _meta: privateUI },
    async ({ editorId, key, files }) => attachmentResult(await wizardImages(open(editorId, key), files)));
  server.registerTool('open_wizard_preview', { inputSchema: z.object(credentials), _meta: privateUI },
    async ({ editorId, key }) => result(await openWizardPreview(open(editorId, key))));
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
/** The actions that the server answers, or checks before the page gets them. The folder of the open model is the workspace. */
const serverActions: Record<string, (editorId: string, input: Record<string, unknown>) => Promise<unknown>> = {
  async list_models(editorId) {
    const path = sessions.pathOf(editorId);
    return { workspace: await folderPath(path), open: basename(path), models: (await folderIndex(path)).files };
  },
  async open_file(editorId, input) {
    const path = String(input.path ?? '').trim();
    await folderModel(sessions.pathOf(editorId), path);
    return sessions.call(editorId, 'open_file', { path });
  },
  async create_model(editorId, input) {
    const asked = typeof input.path === 'string' ? input.path.trim() : '';
    if (!asked) throw new Error('Give the file name of the new model in "path", for example "my-decision.dmn". It goes into the folder of the open model.');
    if (input.name !== undefined && (typeof input.name !== 'string' || input.name.length > 200)) throw new Error('"name" must be a text of at most 200 characters.');
    const path = /\.dmn$/i.test(asked) ? asked : asked + '.dmn';
    const full = await folderModel(sessions.pathOf(editorId), path, false);
    if (await stat(full).then(() => true, () => false)) throw new Error(`The file "${path}" exists already. Nothing was changed. Open it with open_file, or give another name.`);
    return sessions.call(editorId, 'create_model', { path, name: typeof input.name === 'string' ? input.name.trim() : '', open: input.open !== false });
  },
  async build_wizard(editorId, input) {
    const summary = await sessions.call(editorId, 'get_model_summary', {}) as { unsavedChanges?: boolean; file?: string | null };
    const path = sessions.pathOf(editorId);
    // The page answers after its editor follows the model that shows. If the two still differ, nothing is built.
    if (summary.file && basename(summary.file) !== basename(path)) throw new Error(`The workbench shows "${basename(summary.file)}", and the editor is still at "${basename(path)}". Nothing was built. Call build_wizard again.`);
    if (summary.unsavedChanges) throw new Error('The workbench has unsaved changes, and the wizard is built from the saved files. Ask the user to save first (Ctrl S).');
    const built = await buildWizardFile(path, input);
    // The user opened another model during the build: the result is not for the Wizard view that shows now.
    if (sessions.pathOf(editorId) !== path) return built;
    // The Wizard view shows the result, with "Open the file".
    await sessions.call(editorId, 'wizard_built', built as unknown as Record<string, unknown>).catch(() => {});
    return built;
  },
  async preview_wizard(editorId) {
    const path = sessions.pathOf(editorId);
    let opened: Awaited<ReturnType<typeof openWizardPreview>>;
    try { opened = await openWizardPreview(path); }
    catch (error) { throw new Error(`The preview of "${basename(path)}" could not open. ${(error as Error).message} Call build_wizard first.`); }
    return { ...opened, opened: true, note: opened.submit ? 'The preview page is open in the browser of the user. It shows the message that the wizard sends on Submit, and the user chooses what the host answers.' : 'The preview page is open in the browser of the user. This wizard has no Submit button, so it sends nothing to a host page. To add one, put "submit" in export.explicitActions of the sidecar, with export.submit.targetOrigin.' };
  },
};

const workbench: ActionSource = {
  scopedResources: true,
  actionList: ACTIONS.map(action => {
    const schema = action.inputSchema ?? {};
    return { ...action,
      inputSchema: { ...schema, type: 'object',
        properties: { ...schema.properties as object, editorId: { type: 'string', description: 'The editorId supplied by the open workbench.' } },
        required: [...(schema.required as string[] ?? []), 'editorId'] },
      run: async input => {
        const { editorId, ...args } = input as Record<string, unknown>;
        return serverActions[action.name] ? serverActions[action.name](String(editorId), args) : sessions.call(String(editorId), action.name, args);
      },
    };
  }),
};
const skills = await loadSkills([fileURLToPath(new URL('./skills/', import.meta.url))]);
const prompts = PROMPTS.filter(prompt => ['explain_decision', 'why_failed', 'check_coverage'].includes(prompt.name));
const instructions = DEFAULT_INSTRUCTIONS
  + '\nUse the editorId supplied by the active workbench. A proposal can change the model, its test cases and its wizard sidecar. The user accepts or rejects it, and only the user saves.';
serveStdio(context => buildServer({ workbench, version, instructions, skills, extend, icons, prompts }, context.era));
