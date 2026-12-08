/** Host adapter for the shared workbench. Only this package's browser build imports it. */
import { App } from '@modelcontextprotocol/ext-apps';
import { z } from 'zod';
import { buildSnapshot, wizardContextText, chatName, diskChangedShown, editorLoaded, hasAsk, leaveModel, openModelPath, parseDmn, refreshFiles, saving, setCompanions, switchEditorDocument, toast, waitingProposal,
  type AgentRequest, type ExportKind, type ExportResult, type FileEntry, type HostApi, type ServerEvents, type ServerInfo, type WizardBuild } from '@dmn-workbench/workbench/host';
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
interface Attachment {
  editorId: string; key: string; model: string;
  destination: string;
  local?: { content: string; etag: string };
  loan?: { content: string; etag: string };
}
let attachment: Attachment;
let uri: string, etag: string | undefined, writable = false;
let handlers: ServerEvents | undefined;
/** The files next to the model that this page read or wrote, with the tag of their content. A write gives the tag back: the server replaces a file only when it still has that content. */
const tags = new Map<string, string>();
/** The tag of a file as the server saw it on disk last, after a change by another program. `null`: the file is gone. */
const onDisk = new Map<string, string | null>();
/** The files for which the user saw "the file changed on disk" and chose to keep the version of the page. */
const accepted = new Set<string>();
/** For each read: the tag that the page had before it. A reload that the page drops goes back to that tag. */
const beforeRead = new Map<string, { tag: string | undefined; read: string | null }>();
/** A read gives the page the text that is on disk now: that is its version from here on. */
function wasRead(path: string, tag: string | null) {
  beforeRead.set(path, { tag: tags.get(path), read: tag });
  if (tag) tags.set(path, tag); else tags.delete(path);
  onDisk.delete(path);
  accepted.delete(path);
}
/** A write gives the page and the disk the same text. */
function wasWritten(path: string, tag: string) {
  tags.set(path, tag);
  onDisk.delete(path);
  accepted.delete(path);
  beforeRead.delete(path);
}
/**
 * The page read these files for a reload and then did not use them (the user made a change in the meantime). The
 * page still shows the older text, so a save must be checked against the older tag, not against the one of the read.
 */
export function readsDropped(paths: string[]) {
  for (const path of paths) {
    const before = beforeRead.get(path);
    beforeRead.delete(path);
    if (!before || (tags.get(path) ?? null) !== before.read || before.tag === (before.read ?? undefined)) continue;
    if (before.tag) tags.set(path, before.tag); else tags.delete(path);
    onDisk.set(path, before.read);
  }
}
/**
 * The tag that a write gives the server. Normally the one of the last read or write. After the user saw "the file
 * changed on disk" and chose to keep the version of the page, it is the tag of the file on disk: the save then
 * replaces that file (or makes it again, when it is gone). Without that choice, a save is refused by the old tag.
 */
const expected = (path: string) => (accepted.has(path) && onDisk.has(path) ? onDisk.get(path)! : tags.get(path) ?? null);
/** The warning went away while the page still has changes: the user chose "Keep my version". */
let warningShown = false;
function noteWarning() {
  const shown = diskChangedShown();
  if (warningShown && !shown && buildSnapshot().unsavedChanges) for (const path of onDisk.keys()) accepted.add(path);
  warningShown = shown;
}
const sha256 = async (text: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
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
  // ChatGPT reads the wanted size from the resource. Another host (Claude) gets a request from the page.
  fitEditor(app, 'Choose a model', !app.getHostCapabilities()?.experimental?.['openai/resource']);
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
    tags.clear();
    onDisk.clear();
    accepted.clear();
    beforeRead.clear();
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
/**
 * The context of the model in the chat: the open file and its editor, and what the user picked in the Wizard view. The
 * host sends the last one with the next message of the user. An update that says the same is not sent again.
 */
let published = '';
async function publishEditor(snapshot?: ReturnType<typeof buildSnapshot>) {
  if (!app.getHostCapabilities()?.updateModelContext) return;
  const file = 'DMN Workbench file ' + attachment.model + ', editorId ' + attachment.editorId;
  const wizard = wizardContextText(snapshot ?? buildSnapshot());
  const text = file + '\n' + wizard;
  if (text === published) return;
  published = text;
  try {
    await app.updateModelContext({ content: [{ type: 'text', text: file }, ...(wizard ? [{ type: 'text' as const, text: wizard }] : [])] });
  } catch (error) {
    // the host did not take it: the next push sends it again (unless a newer update was sent in the meantime)
    if (published === text) published = '';
    throw error;
  }
}
// Start the handshake after module evaluation, once the shared UI has installed its error handling.
let connection: Promise<void> | undefined;
const ready = () => connection ??= attach();
export async function getInfo(): Promise<ServerInfo> {
  await ready();
  return { workspace: attachment.model, version, dev: false, assistant: canMessage() ? 'chat' : 'mcp', copilot: canMessage(), wizardCompiler: true };
}
/** A tool for the files in the folder of the open model (see folder.ts of the server). */
const folder = <T>(name: string, args: Record<string, unknown> = {}) => tool<T>(name, { editorId: attachment.editorId, key: attachment.key, ...args });
interface FolderIndex { files: FileEntry[]; models: { path: string; namespace: string; name: string }[] }
/**
 * The models in the folder of the open model. Before the page has a model open, the list is only the model that the
 * user chose: the page opens the first model of the list.
 */
let listedFolder = false;
export async function listFiles(): Promise<FileEntry[]> {
  await ready();
  const { model } = attachment;
  const all = (await folder<FolderIndex>('folder_index')).files;
  const chosen = all.find(f => f.path === model) ?? { path: model, hasTests: false, hasSidecar: false };
  listedFolder = !!openModelPath();
  const files = listedFolder ? (all.includes(chosen) ? all : [chosen, ...all]) : [chosen];
  setCompanions(files);
  return files;
}
/**
 * The page opened another model of the folder (Go to, an imported model, a new model, or the assistant with
 * open_file). The editor of the server follows it: Save, the wizard build and Export are for that model then.
 */
let following: Promise<void> = Promise.resolve();
/** A model that the editor could not follow. It is not tried again at each change of the page. */
let refused: string | null = null;
function follow() {
  return following = following.then(async () => {
    // The user can open a second model before the server answers for the first. The answer of the server is always
    // taken (its editor is at that model then), and the loop goes on until the editor is at the model that shows.
    for (let turn = 0; turn < 4; turn++) {
      const path = openModelPath();
      if (switching || !path || path === attachment.model || path === refused) return;
      refused = path;
      const { editorId, key } = attachment;
      const file = await folder<Required<Pick<Attachment, 'model' | 'destination' | 'local'>>>('follow_model', { path });
      refused = null;
      // The user chose another model in "Models" in the meantime: that editor is another one, and this answer is not for it.
      if (attachment.editorId !== editorId) return;
      // The tag is the one of the text that the page read and shows. The server read the file a moment later: with
      // its tag, a save would replace a change that another program made between the two reads.
      attachment = { editorId, key, ...file, local: { content: file.local.content, etag: tags.get(file.model) ?? file.local.etag } };
      showDestination();
      await rememberOpenModel();
      await publishEditor();
    }
  }).catch(error => toast('The editor could not change to the other model. ' + (error as Error).message, 'error'));
}
/**
 * Before a save, a wizard build or an export: the editor must be at the model that shows. A follow that failed is
 * tried one more time, and the operation stops when the editor is still at another model.
 */
async function atOpenModel(wanted?: string) {
  await follow();
  const path = openModelPath();
  if (!switching && path && path !== attachment.model) await again();
  // The caller made its content from one model. Another model can be open now (the assistant opened it meanwhile).
  if (wanted && wanted !== attachment.model) throw new Error(`"${wanted}" is not the open model any more. Nothing was done. Open it again, then do this again.`);
}
async function again() {
  refused = null;
  await follow();
  if (!switching && openModelPath() !== attachment.model) throw new Error(`The editor is still at "${attachment.model}", not at the model that shows. Nothing was done. Open the model again with Go to.`);
}
/** The models in the folder of the open model: an imported model must be there. */
export const listModelIndex = async () => (await folder<FolderIndex>('folder_index')).models;
export async function readFileOrNull(path: string) {
  if (path === attachment.model) {
    if (attachment.local || attachment.loan) {
      // The text on disk now, not the one from the moment when the model was chosen: the page reads again after a change.
      const { file } = await folder<{ file: { content: string; etag: string } | null }>('folder_read', { path });
      if (!file) throw new Error('The model is no longer at this path. Use Models to locate it.');
      attachment[attachment.local ? 'local' : 'loan'] = { content: file.content, etag: file.etag };
      wasRead(path, file.etag);
      return { path, content: file.content, mtime: 0 };
    }
    const reply = await app.readServerResource({ uri, _meta: { 'openai/resource': { representation: 'text' } } });
    const data = reply.contents.find(c => c.uri === uri);
    if (!data || !('text' in data)) throw new Error(chatName + ' could not read this DMN as text.');
    const meta = z.object({ etag: z.string().optional(), writable: z.boolean().optional() }).parse(data._meta?.['openai/resource'] ?? {});
    etag = meta.etag;
    writable = meta.writable === true;
    wasRead(path, await sha256(data.text));
    return { path, content: data.text, mtime: 0 };
  }
  const { file } = await folder<{ file: { path: string; content: string; etag: string } | null }>('folder_read', { path });
  wasRead(path, file?.etag ?? null);
  if (!file) return null;
  return { path, content: file.content, mtime: 0 };
}
export async function readFile(path: string) {
  const file = await readFileOrNull(path);
  if (!file) throw Object.assign(new Error('The file is not in the folder of the model: ' + path), { status: 404 });
  return file;
}
export async function writeFile(path: string, content: string) {
  noteWarning();
  // A save of a model that the page opened a moment ago waits until the editor follows that model.
  await atOpenModel();
  if (path !== attachment.model) {
    // A file that this page did not read is new: the server refuses when the name is taken.
    const { etag } = await folder<{ etag: string }>('folder_write', { path, content, etag: expected(path) });
    wasWritten(path, etag);
    return { path, mtime: 0 };
  }
  if (attachment.local) {
    const { editorId, key, local } = attachment;
    const saved = await tool<{ etag: string }>('save_local_model', { editorId, key, content, etag: expected(path) ?? local.etag });
    // The user can open another model while the save runs: the answer is for the model that was saved, not for
    // the one that is open now. The tag is kept for the next time that the saved model opens.
    wasWritten(path, saved.etag);
    if (attachment.editorId === editorId && attachment.model === path && attachment.local) attachment.local = { content, etag: saved.etag };
    return { path, mtime: 0 };
  }
  if (attachment.loan) {
    const { editorId, key, loan } = attachment;
    const { etag } = await tool<{ etag: string }>('save_loan', { editorId, key, content, etag: expected(path) ?? loan.etag });
    wasWritten(path, etag);
    if (attachment.editorId === editorId && attachment.model === path && attachment.loan) attachment.loan = { content, etag };
    return { path, mtime: 0 };
  }
  if (!writable || !etag) throw new Error(chatName + ' did not provide writable, versioned access to this file.');
  const write = (ifMatch: string) => (app as unknown as FileProtocol).request({ method: 'openai/resources/write', params: { uri, text: content, ifMatch } }, writeResult);
  let saved = await write(etag);
  // The user saw that the file changed on disk and chose to keep the version of the page. Only that version is
  // replaced: the file is read again, and when its text is not the one that the user accepted, the save is refused.
  if (saved.outcome === 'conflict' && accepted.has(path)) {
    const reply = await app.readServerResource({ uri, _meta: { 'openai/resource': { representation: 'text' } } });
    const data = reply.contents.find(c => c.uri === uri);
    const now = data && 'text' in data ? z.object({ etag: z.string().optional() }).parse(data._meta?.['openai/resource'] ?? {}).etag : undefined;
    if (data && 'text' in data && now && await sha256(data.text) === onDisk.get(path)) saved = await write(now);
  }
  if (saved.outcome === 'conflict') throw new Error('The file changed on disk. Your edits are still open. Reconcile them before reopening.');
  if (saved.outcome === 'too-large') throw new Error('The file exceeds the write limit of ' + chatName + '.');
  etag = saved.etag;
  wasWritten(path, await sha256(content));
  return { path, mtime: 0 };
}

export async function askCopilot(prompt: string) {
  if (!canMessage()) throw new Error('This client cannot send a message to the active chat.');
  const id = crypto.randomUUID();
  const message = {
    role: 'user' as const, content: [{ type: 'text' as const, text: prompt + '\n\nUse the DMN Workbench tools with editorId ' + attachment.editorId + '. Return your explanation to the open Ask panel using answer_workbench with requestId ' + id + '.' }],
    ...(extendedMessages() ? { _meta: { 'openai/message': { target: 'active', send: true } } } : {}),
  };
  // A workbench that was opened from the plugin page (not from a chat) has no chat to send to. Found in the ChatGPT app, 6 December 2026.
  const reply = await app.sendMessage(message).catch(error => {
    if (/composer/i.test(String((error as Error)?.message))) throw new Error('This window has no chat. Open DMN Workbench from a chat (ask ' + chatName + ' to open it), then send the request again.');
    throw error;
  });
  if (reply.isError) throw new Error(chatName + ' declined the message.');
  // Without the extended message of ChatGPT, a host can put the text in its chat input and wait for the user. Found in the Claude desktop app, 7 December 2026.
  if (!extendedMessages()) toast('The request is in the chat input of ' + chatName + '. Press Enter there to send it.');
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
  if (['get_model_summary', 'get_selection', 'get_proposal_status'].includes(request.action)) {
    // The user can open another model a moment before the assistant asks: the editor follows first, so that the
    // answer and the next action of the assistant (a wizard build, for example) are for the model that shows.
    await follow();
    return snapshotAnswer(request.action, buildSnapshot());
  }
  if (request.action === 'file_changed') {
    // The page has this version already (its own save, or a read after the change): nothing to do.
    const { path, etag } = request.input as { path: string; etag: string | null };
    if (etag ? tags.get(path) === etag : !tags.has(path)) return true;
    onDisk.set(path, etag);
    accepted.delete(path);
    // A file next to the model is gone, and the page has no changes: the page opens the model again, and it does
    // not ask for a file that the list does not have. So the port notes here that the file is gone. If the page
    // drops that reload, `readsDropped` brings the older tag back.
    const reload = etag === null && path !== attachment.model && !saving() && !buildSnapshot().unsavedChanges;
    tellPage(path);
    if (reload) wasRead(path, null);
    return true;
  }
  if (request.action === 'wizard_built') { handlers!.onWizardBuilt?.(request.input as WizardBuild); return true; }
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
/** The page tells its state after each change. This host needs one fact from it: which model is open. */
/**
 * Tell the page that a file changed on disk. The page does not listen while it saves, so a change that comes in
 * that time is told after the save, unless the save wrote the file or the page read it in the meantime.
 */
function tellPage(path: string) {
  if (!onDisk.has(path)) return;
  if (saving()) { setTimeout(() => tellPage(path), 300); return; }
  handlers?.onFileChanged(path, 0);
}
export const pushState = async (snapshot?: unknown) => {
  noteWarning();
  // The first list had only the model that the user chose. Now that it is open, the page gets the whole folder.
  if (!listedFolder && openModelPath()) { listedFolder = true; void refreshFiles(); }
  await follow();
  // a new pick in the Wizard view goes to the context of the chat
  if (attachment) await publishEditor(snapshot as ReturnType<typeof buildSnapshot> | undefined).catch(() => { /* the context is extra: the tools still give the selection */ });
};
export const hasVersion = () => false;
/** A new model in the folder of the open model. The server never replaces a file here. */
export async function createFile(path: string, content: string) {
  const { etag } = await folder<{ etag: string }>('folder_write', { path, content, etag: null });
  tags.set(path, etag);
  return { path, mtime: 0 };
}
export async function removeSidecarFile(path: string) {
  noteWarning();
  const reply = await folder<{ path: string; removed: boolean }>('folder_remove_sidecar', { path, etag: expected(path) });
  tags.delete(path);
  onDisk.delete(path);
  accepted.delete(path);
  beforeRead.delete(path);
  return reply;
}
/** The server of the plugin builds <name>.wizard.html next to the model, from the saved files. */
export const buildWizard = async (path: string) => { await atOpenModel(path); return folder<WizardBuild>('build_wizard_file'); };
/** The page is a frame in the app and cannot open a file. The server opens it in the browser of the user. */
export const openWizardHtml = (_path: string) => folder<{ ok: boolean }>('open_wizard_file');
/** The server opens the preview page (the built wizard in a stand-in host page) in the browser of the user. */
export const openWizardPreview = (_path: string) => folder<{ ok: boolean; url: string }>('open_wizard_preview');
/** The server writes the export file next to the model, with a fixed name for each kind. */
export const exportFile = async (path: string, kind: ExportKind, content: string) => { await atOpenModel(path); return folder<ExportResult>('folder_export', { kind, content }); };
export const openExport = (path: string) => folder<{ ok: boolean }>('folder_open_export', { path });
export const wizardHtmlUrl = () => '', wizardPreviewUrl = () => '';
/**
 * The picture files of the sidecar (logo, pictures, icons) for the live wizard, as data addresses: the server reads
 * them next to the open model. For another model (the page changes models) the preview shows the file names.
 */
export async function wizardImages(path: string, files: string[]) {
  await ready();
  await follow();
  if (path !== attachment.model) return { images: {} as Record<string, string> };
  return folder<{ images: Record<string, string> }>('folder_wizard_images', { files });
}

({ getInfo, listFiles, listModelIndex, readFile, readFileOrNull, hasVersion, writeFile, createFile, removeSidecarFile,
  pushState, askCopilot, buildWizard, wizardHtmlUrl, wizardPreviewUrl, openWizardPreview, openWizardHtml, wizardImages,
  connectEvents, exportFile, openExport }) satisfies HostApi;
