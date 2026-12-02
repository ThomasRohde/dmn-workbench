/**
 * DMN Workbench as a GitHub Copilot canvas extension.
 *
 * This is the only part that knows Copilot. It runs in its own Node process, registers one canvas with the
 * Copilot SDK, and starts a workbench (packages/host-core) for each open canvas. The page has ready-made Copilot
 * actions in its menus (packages/workbench/src/copilot/actions.ts); each one sends a request with its context and
 * a "requestRef" that the agent passes back with propose_change.
 *
 * The file is bundled to .github/extensions/dmn-workbench/extension.mjs. The places below are from that folder.
 *
 * The wizard compiler: the extension folder carries its own copy in ./wizard (compile.mjs and assets.json), so the
 * extension works when only .github/extensions/dmn-workbench is present. "npm run build -w @dmn-workbench/workbench"
 * builds the wizard package and copies the two files there. In the repository, packages/wizard/dist is used
 * instead when it is newer.
 */
import { randomBytes } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { askSession } from './answer';
import { ACTIONS, cleanRoot, startDevServer, startWorkbench, text, type AssistantPort, type Workbench } from '@dmn-workbench/host-core';

const here = dirname(fileURLToPath(import.meta.url));
const uiDir = join(here, 'ui');
/** Where the built compiler can be: the copy in this folder, and the build of the wizard package in the repository. */
const compilerPlaces = [join(here, 'wizard', 'compile.mjs'), resolve(here, '..', '..', '..', 'packages', 'wizard', 'dist', 'compile.mjs')];
const argv = process.argv.slice(2);
const ASK_TIMEOUT_MS = 10 * 60 * 1000;

if (argv.includes('--dev')) {
  await startDevServer({ argv, uiDir, compilerPlaces });
} else {
  // The Copilot app gives this module to the extension when it loads it (see copilot-sdk.d.ts).
  const { createCanvas, joinSession } = await import('@microsoft/copilot-sdk/extension');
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
    id: 'dmn-workbench',
    displayName: 'DMN Workbench',
    description: 'Build, check, test and explain DMN decision models (decision tables, FEEL, BKMs) with a diagram, editors and live test results. Read with get_model_summary, get_element, get_neighbourhood and get_rule; change only with propose_change. The user can send ready-made requests from the canvas: answer them as the request says.',
    // The path is from the folder of extension.mjs. The Copilot SDK has the field; where the app shows the icon is not known.
    icon: 'icon.svg',
    inputSchema: { type: 'object', properties: { file: { ...text, description: 'Optional: path of a .dmn file to open, relative to the workspace root.' } } },
    async open(ctx: any) {
      const { instanceId } = ctx;
      if (!instances.has(instanceId)) {
        const root = cleanRoot(ctx.session?.workingDirectory ?? rootFromLocation);
        const base = '/' + randomBytes(24).toString('hex') + '/';
        instances.set(instanceId, startWorkbench({ root, uiDir, compilerPlaces, base, assistant }).catch(error => { instances.delete(instanceId); throw error; }));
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
    actions: ACTIONS.map(({ group, description, ...a }) => ({ ...a, description: `[${group}] ${description}`, handler: async (ctx: any) => (await find(ctx)).actions[a.name](ctx.input ?? {}) })),
  });
  session = await joinSession({ canvases: { definitions: [canvas] } });
}
