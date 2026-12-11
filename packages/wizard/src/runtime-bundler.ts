/**
 * The bundler of scripts/build.mjs, for a compiler that runs from the sources (tests, development). That file has
 * the bundle options of each runtime script, so a script from the sources is the same as the script in dist/.
 * In dist/ the scripts are built already, and this is not used.
 */
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export async function runtimeBundler(buildScript: string, notBuilt: string): Promise<(name: string) => Promise<string>> {
  if (!existsSync(buildScript)) throw new Error(`${notBuilt} Run "npm run build -w @dmn-workbench/wizard" first.`);
  const loaded = (await import(pathToFileURL(buildScript).href)) as { bundleRuntime: (name: string) => Promise<string> };
  return loaded.bundleRuntime;
}
