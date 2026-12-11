/**
 * DMN Workbench as a GitHub Copilot canvas extension.
 *
 * This is the only part that knows Copilot. It runs in its own Node process, registers one canvas with the
 * Copilot SDK, and starts a workbench (packages/host-core) for each open canvas. The page has ready-made Copilot
 * actions in its menus (packages/workbench/src/copilot/actions.ts); each one sends a request with its context and
 * a "requestRef" that the agent passes back with propose_change.
 *
 * The file is bundled to plugin/extensions/dmn-workbench/extension.mjs. The places below are from that folder.
 *
 * The wizard compiler: the extension folder carries its own copy in ./wizard (compile.mjs, cli.mjs, assets.json and
 * decide.mjs), so the extension works when only plugin/extensions/dmn-workbench is present. "npm run build -w
 * @dmn-workbench/workbench" builds the wizard package and copies the files there. In the repository, packages/wizard/dist is used
 * instead when it is newer.
 */
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { askSession } from './answer';
import { canvasDeclaration } from './declaration';
import { cleanRoot, startDevServer, startWorkbench, type AssistantPort, type Workbench } from '@dmn-workbench/host-core';

const here = dirname(fileURLToPath(import.meta.url));
const uiDir = join(here, 'ui');
/** Where the built compiler can be: the copy in this folder, and the build of the wizard package in the repository. */
const compilerPlaces = [join(here, 'wizard', 'compile.mjs'), resolve(here, '..', '..', '..', 'packages', 'wizard', 'dist', 'compile.mjs')];
const argv = process.argv.slice(2);
/**
 * Where the view of the user is kept (the layout of the tiles, the sizes of the panes, the last model of a folder).
 * A canvas has a new address each time, so the store of its page starts empty: the server keeps the entries here.
 */
const viewFile = join(homedir(), '.dmn-workbench', 'view.json');
const ASK_TIMEOUT_MS = 10 * 60 * 1000;

if (argv.includes('--dev')) {
  await startDevServer({ argv, uiDir, compilerPlaces });
} else {
  // The Copilot app gives this module to the extension when it loads it (see copilot-sdk.d.ts).
  // A Copilot app before 1.5 has the SDK under the name @github/copilot-sdk, and wants the canvases as a plain
  // list. The choice is made by the import that works, not by a version number. Remove the old way when 1.5 is
  // the oldest app that is supported (see TODO.md).
  let oldSdk = false;
  const sdk = await import('@microsoft/copilot-sdk/extension').catch(() => {
    oldSdk = true;
    return import('@github/copilot-sdk/extension');
  });
  const { createCanvas, joinSession } = sdk;
  const instances = new Map<string, Promise<Workbench>>();
  const rootFromLocation = resolve(here, '..', '..', '..');
  let session: any = null;
  /**
   * Give the agent a full turn with the request from the page. `sendAndWait` puts the request in the chat
   * as a user message, lets the agent work (it can call the canvas actions below) and returns its last
   * message. The page gets every message of the turn (see answer.ts). When that takes longer than the timeout, the agent goes on and the answer is in the chat only.
   */
  const assistant: AssistantPort = {
    name: 'GitHub Copilot',
    connected: () => !!session,
    async ask(prompt) {
      if (!session) throw new Error('The workbench is not connected to a Copilot session yet. Try again in a moment.');
      return askSession(session, prompt, ASK_TIMEOUT_MS);
    },
  };
  const find = async (ctx: any) => {
    const pending = instances.get(ctx?.instanceId) ?? [...instances.values()].pop();
    if (!pending) throw new Error('The DMN Workbench canvas is not open. Open the canvas first.');
    return pending;
  };
  const canvas = createCanvas({
    ...canvasDeclaration,
    async open(ctx: any) {
      const { instanceId } = ctx;
      if (!instances.has(instanceId)) {
        const root = cleanRoot(ctx.session?.workingDirectory ?? rootFromLocation);
        const base = '/' + randomBytes(24).toString('hex') + '/';
        instances.set(instanceId, startWorkbench({ root, uiDir, compilerPlaces, base, assistant, viewFile }).catch(error => { instances.delete(instanceId); throw error; }));
      }
      const instance = await instances.get(instanceId)!;
      const file = typeof ctx.input?.file === 'string' && ctx.input.file ? '?file=' + encodeURIComponent(ctx.input.file.replace(/\\/g, '/')) : '';
      return { url: instance.url + file, title: 'DMN Workbench' };
    },
    async onClose({ instanceId }: { instanceId: string }) {
      const pending = instances.get(instanceId);
      instances.delete(instanceId);
      if (pending) (await pending).close();
    },
    actions: canvasDeclaration.actions.map(a => ({ ...a, handler: async (ctx: any) => (await find(ctx)).actions[a.name](ctx.input ?? {}) })),
  });
  session = await joinSession({ canvases: oldSdk ? [canvas] : { definitions: [canvas] } });
}
