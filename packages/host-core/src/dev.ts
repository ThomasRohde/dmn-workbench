/**
 * The development server: a workbench without an assistant, with the `dev/` routes open.
 *   POST /dev/action/<name>   runs an action of the assistant (JSON body = the action input),
 *   GET  /dev/asks            lists the "Ask" requests that the page sent (they go nowhere here),
 *   POST /dev/answer          {id, text} answers one of them, as the assistant would.
 */
import { cleanRoot } from './files';
import { startWorkbench, type Workbench } from './server';

export interface DevOptions {
  /** The arguments of the command line: --port <number>, --root <workspace folder>, --watch poll|watch. */
  argv: string[];
  uiDir: string;
  compilerPlaces: string[];
}

export async function startDevServer({ argv, uiDir, compilerPlaces }: DevOptions): Promise<Workbench> {
  const argValue = (name: string) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const root = cleanRoot(argValue('--root') ?? process.cwd());
  const instance = await startWorkbench({ root, uiDir, compilerPlaces, port: Number(argValue('--port') ?? 5173), base: '/', watchMode: argValue('--watch') ?? 'auto', dev: true });
  console.log(`DMN Workbench dev server: ${instance.url}  (workspace: ${root})`);
  return instance;
}
