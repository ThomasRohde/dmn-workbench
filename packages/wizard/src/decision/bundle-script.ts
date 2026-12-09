/**
 * Bundles the decision script (script-main.ts, the decider and the engine) into one ES module for Node, from the
 * sources. scripts/build.mjs does the same for dist/assets.json, with the same options: keep the two the same.
 */
import { dirname, resolve } from 'node:path';

export const DECISION_SCRIPT_OPTIONS = { bundle: true, format: 'esm', platform: 'node', target: 'node18', minify: true, write: false, legalComments: 'none' } as const;

export async function bundleDecisionScript(entry: string): Promise<string> {
  const { build } = await import('esbuild');
  const engineEntry = resolve(dirname(entry), '../../../engine/src/index.ts');
  const out = await build({ entryPoints: [entry], ...DECISION_SCRIPT_OPTIONS, alias: { '@dmn-workbench/engine': engineEntry } });
  return out.outputFiles[0].text;
}
