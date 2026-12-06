/** Host adapter for the shared workbench. Only this package's browser build imports it. */
import { App } from '@modelcontextprotocol/ext-apps';
import { z } from 'zod';
import { buildSnapshot, companionsChanged, editorLoaded, hasAsk, leaveModel, normalizedTests, parseDmn, saving, setCompanions, switchEditorDocument, toast, waitingProposal,
  type AgentRequest, type FileEntry, type HostApi, type ServerEvents, type ServerInfo, type WizardBuild } from '@dmn-workbench/workbench/host';
import { snapshotAnswer } from '@dmn-workbench/host-core/snapshot';
import { version } from '../package.json';
import { fitEditor } from './display';
import { chooseModel } from './model-picker';

const app = new App({ name: 'DMN Workbench', version }, { availableDisplayModes: ['inline', 'fullscreen'] }, { autoResize: false });
const extendedMessages = () => app.getHostCapabilities()?.experimental?.['openai/message'] != null;
const canMessage = () => extendedMessages() || !!app.getHostCapabilities()?.message;
const writeResult = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('saved'), etag: z.string() }),
  z.object({ outcome: z.literal('conflict'), etag: z.string() }),
  z.object({ outcome: z.literal('too-large'), maxBytes: z.number() }),
]);
// MCP Apps types list the portable methods. ChatGPT additionally negotiates this file-editor method.
type FileProtocol = {
  request(request: { method: 'openai/resources/write'; params: { uri: string; text: string; ifMatch: string } },
    schema: typeof writeResult): Promise<z.infer<typeof writeResult>>;
};
interface Companion { path: string; content: string }
interface Attachment {
  editorId: string; key: string; model: string; tests: Companion | null; wizard: Companion | null;
  destination: string;
  local?: { content: string; etag: string };
  loan?: { content: string; etag: string };
}
let attachment: Attachment;
let uri: string, etag: string | undefined, writable = false;
let handlers: ServerEvents | undefined;
const tool = async <T>(name: string, args: Record<string, unknown> = {}) => {
  const reply = await app.callServerTool({ name, arguments: args });
  if (!reply.isError && reply._meta?.['dmn-workbench/attachment']) return reply._meta['dmn-workbench/attachment'] as T;
  const first = reply.content?.find(item => item.type === 'text');
  if (reply.isError || !first || first.type !== 'text') throw new Error(first?.text || 'The workbench plugin could not answer.');
  return JSON.parse(first.text) as T;
};

async function attach() {
  let receive!: (args: unknown) => void;
  const input = new Promise<unknown>(resolve => { receive = resolve; });
  app.ontoolinput = params => receive(params.arguments);
  await app.connect();
  const { file, example } = z.object({ file: z.object({ name: z.string(), resourceUri: z.string() }).optional(), example: z.literal('loan').optional() }).parse(await input);
  fitEditor(app, 'Choose a model');
  if (file) {
    if (!app.getHostCapabilities()?.experimental?.['openai/resource']) throw new Error('This client does not support local file editors.');
    uri = file.resourceUri;
    attachment = await tool<Attachment>('attach_editor');
    if (attachment.model !== file.name) throw new Error('The active file changed. Reopen the editor.');
  } else {
    attachment = example ? await tool<Attachment>('attach_loan') : (await pick(false))!;
    const models = document.querySelector<HTMLButtonElement>('#host-models')!;
    models.hidden = false;
    models.onclick = async () => {
      if (saving()) { toast('Wait for Save to finish.'); return; }
      if (waitingProposal()) { toast('Accept or reject the current proposal before switching models.'); return; }
      models.disabled = true;
      try {
        const next = await pick(true);
        if (next) leaveModel('switch models', () => switchModel(next));
      } finally { models.disabled = false; }
    };
  }
  showDestination();
  await publishEditor();
}
let switching = false;
async function switchModel(next: Attachment) {
  if (switching || saving()) return;
  switching = true;
  const root = document.getElementById('app')!;
  root.inert = true;
  try {
    // Saving in the confirmation dialog can change the very document being reopened.
    if (next.destination === attachment.destination) next = await openSelection(next.local ? next.destination : undefined);
    const previous = attachment;
    attachment = next;
    void tool('detach_editor', { editorId: previous.editorId, key: previous.key }).catch(() => {});
    showDestination();
    await switchEditorDocument(next.model);
    await rememberOpenModel();
    await publishEditor();
  } catch (error) { toast((error as Error).message, 'error'); }
  finally { root.inert = false; switching = false; }
}
async function openSelection(path?: string) {
  if (!path) return tool<Attachment>('attach_loan');
  const selected = await tool<Attachment>('attach_local_model', { path });
  const parsed = parseDmn(selected.local!.content);
  if (!parsed.model) throw new Error(parsed.issues[0]?.message ?? 'This file could not be opened as DMN.');
  return selected;
}
function pick(cancel: boolean) {
  return chooseModel<Attachment>({
    cancel, recent: () => tool('recent_models'), browse: folder => tool('browse_models', { folder }),
    open: openSelection,
  });
}
async function rememberOpenModel() {
  if (attachment.loan || !editorLoaded()) return;
  const { editorId, key } = attachment;
  await tool('remember_open_model', { editorId, key }).catch(() => toast('Could not update Recent models.', 'error'));
}
function showDestination() {
  document.title = attachment.model + ' · DMN Workbench';
  document.getElementById('host-source')!.textContent =
    (attachment.loan ? 'Save writes the loan practice copy to ' : 'Save writes to ') + attachment.destination;
}
async function publishEditor() {
  if (app.getHostCapabilities()?.updateModelContext) await app.updateModelContext({
    content: [{ type: 'text', text: 'DMN Workbench file ' + attachment.model + ', editorId ' + attachment.editorId }],
  });
}
// Start the handshake after module evaluation, once the shared UI has installed its error handling.
let connection: Promise<void> | undefined;
const ready = () => connection ??= attach();
export async function getInfo(): Promise<ServerInfo> {
  await ready();
  return { workspace: attachment.model, version, dev: false, assistant: canMessage() ? 'chat' : 'mcp', copilot: canMessage(), wizardCompiler: true };
}
export async function listFiles(): Promise<FileEntry[]> {
  await ready();
  const { model, tests, wizard } = attachment;
  const files = [{ path: model, hasTests: !!tests, hasSidecar: !!wizard, testsFile: tests?.path, sidecarFile: wizard?.path }];
  setCompanions(files);
  return files;
}
export async function listModelIndex() { return []; }
export async function readFileOrNull(path: string) {
  if (path === attachment.model) {
    if (attachment.local) return { path, content: attachment.local.content, mtime: 0 };
    if (attachment.loan) return { path, content: attachment.loan.content, mtime: 0 };
    const reply = await app.readServerResource({ uri, _meta: { 'openai/resource': { representation: 'text' } } });
    const data = reply.contents.find(c => c.uri === uri);
    if (!data || !('text' in data)) throw new Error('ChatGPT could not read this DMN as text.');
    const meta = z.object({ etag: z.string().optional(), writable: z.boolean().optional() }).parse(data._meta?.['openai/resource'] ?? {});
    etag = meta.etag;
    writable = meta.writable === true;
    return { path, content: data.text, mtime: 0 };
  }
  const companion = [attachment.tests, attachment.wizard].find(c => c?.path === path);
  return companion ? { ...companion, mtime: 0 } : null;
}
export async function readFile(path: string) {
  const file = await readFileOrNull(path);
  if (!file) throw new Error('Open the related file separately: ' + path);
  return file;
}
export async function writeFile(path: string, content: string) {
  const baseline = normalizedTests(attachment.tests?.content ?? '', attachment.model);
  if (path !== attachment.model) {
    if (path === attachment.tests?.path && content === baseline) return { path, mtime: 0 };
    throw new Error('This host saves edits to the open DMN file only.');
  }
  // The shared save writes XML first. Check all companions before committing any part of the save.
  if (companionsChanged(attachment.model, baseline)) {
    throw new Error('This editor can save DMN only. Undo changes to tests or the wizard sidecar before saving.');
  }
  if (attachment.local) {
    const { editorId, key, local } = attachment;
    const saved = await tool<{ etag: string }>('save_local_model', { editorId, key, content, etag: local.etag });
    attachment.local = { content, etag: saved.etag };
    return { path, mtime: 0 };
  }
  if (attachment.loan) {
    const { editorId, key, loan } = attachment;
    const { etag } = await tool<{ etag: string }>('save_loan', { editorId, key, content, etag: loan.etag });
    attachment.loan = { content, etag };
    return { path, mtime: 0 };
  }
  if (!writable || !etag) throw new Error('ChatGPT did not provide writable, versioned access to this file.');
  const saved = await (app as unknown as FileProtocol).request({ method: 'openai/resources/write', params: { uri, text: content, ifMatch: etag } }, writeResult);
  if (saved.outcome === 'conflict') throw new Error('The file changed on disk. Your edits are still open. Reconcile them before reopening.');
  if (saved.outcome === 'too-large') throw new Error('The file exceeds the ChatGPT write limit.');
  etag = saved.etag;
  return { path, mtime: 0 };
}

export async function askCopilot(prompt: string) {
  if (!canMessage()) throw new Error('This client cannot send a message to the active chat.');
  const id = crypto.randomUUID();
  const message = {
    role: 'user' as const, content: [{ type: 'text' as const, text: prompt + '\n\nUse the DMN Workbench tools with editorId ' + attachment.editorId + '. Return your explanation to the open Ask panel using answer_workbench with requestId ' + id + '.' }],
    ...(extendedMessages() ? { _meta: { 'openai/message': { target: 'active', send: true } } } : {}),
  };
  const reply = await app.sendMessage(message);
  if (reply.isError) throw new Error('ChatGPT declined the message.');
  setTimeout(() => handlers?.onAskUpdate({ id, status: 'chat', text: '' }), 0);
  return { id, connected: true };
}

async function action(request: AgentRequest) {
  if (!editorLoaded()) throw new Error('The model is still loading.');
  if (request.action === 'answer_workbench') {
    const { requestId, text } = request.input;
    if (!hasAsk(requestId)) throw new Error('This Ask request is no longer open.');
    handlers!.onAskUpdate({ id: requestId, status: 'answered', text });
    return { delivered: true };
  }
  if (['get_model_summary', 'get_selection', 'get_proposal_status'].includes(request.action)) return snapshotAnswer(request.action, buildSnapshot());
  if (request.action.startsWith('propose_') && waitingProposal()) throw new Error('Review the current proposal first.');
  return handlers!.onRequest(request);
}

export function connectEvents(events: ServerEvents) {
  handlers = events;
  let active = true;
  async function listen() {
    await ready();
    await rememberOpenModel();
    while (active) {
      const auth = { editorId: attachment.editorId, key: attachment.key };
      try {
        const request = await tool<AgentRequest | null>('next_request', auth);
        if (!request || !active || auth.editorId !== attachment.editorId) continue;
        if (switching) {
          await tool('answer_request', { ...auth, id: request.id, error: 'The editor is switching models. Ask again once it opens.' });
          continue;
        }
        let response;
        try { response = { value: await action(request) }; }
        catch (error) { response = { error: (error as Error).message }; }
        await tool('answer_request', { ...auth, id: request.id, ...response });
      } catch (error) {
        // A sleeping window can outlive its stdio server. Rebind the page, preserving its draft and save revision.
        if (auth.editorId === attachment.editorId && String(error).includes('This editor is closed')) {
          const renewed = await (attachment.local ? tool<Attachment>('attach_local_model', { path: attachment.destination }) :
            tool<Attachment>(attachment.loan ? 'attach_loan' : 'attach_editor')).catch(() => null);
          if (auth.editorId === attachment.editorId && renewed?.destination === attachment.destination) {
            attachment.editorId = renewed.editorId;
            attachment.key = renewed.key;
            await publishEditor();
          }
        }
        await new Promise(resolve => setTimeout(resolve, 1500));
      }
    }
  }
  void listen().catch(() => { /* init shows the attachment error */ });
  return () => { active = false; };
}
export const pushState = async () => {};
export const hasVersion = () => false;
const unavailable = async (): Promise<never> => { throw new Error('This action requires the standalone workbench.'); };
export const createFile = unavailable, removeSidecarFile = unavailable;
/** The server of the plugin builds <name>.wizard.html next to the model, from the saved files. */
export const buildWizard = (_path: string) => { const { editorId, key } = attachment; return tool<WizardBuild>('build_wizard_file', { editorId, key }); };
/** The page is a frame in the app and cannot open a file. The server opens it in the browser of the user. */
export const openWizardHtml = (_path: string) => { const { editorId, key } = attachment; return tool<{ ok: boolean }>('open_wizard_file', { editorId, key }); };
export const openWizardPreview = unavailable, exportFile = unavailable, openExport = unavailable;
export const wizardHtmlUrl = () => '', wizardPreviewUrl = () => '';

({ getInfo, listFiles, listModelIndex, readFile, readFileOrNull, hasVersion, writeFile, createFile, removeSidecarFile,
  pushState, askCopilot, buildWizard, wizardHtmlUrl, wizardPreviewUrl, openWizardPreview, openWizardHtml,
  connectEvents, exportFile, openExport }) satisfies HostApi;
