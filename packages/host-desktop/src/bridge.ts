/**
 * The bridge program. An assistant that starts a command starts this file, with the Electron program of the app
 * as Node.js (ELECTRON_RUN_AS_NODE=1). It serves MCP over stdio and passes each action on to the running app.
 * See packages/host-mcp/src/bridge.ts.
 *
 * Arguments: --connection <file> names another connection file (for tests).
 */
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { HOST_VERSION } from '@dmn-workbench/host-core';
import { loadSkills, serveBridge, type LoadedSkills } from '@dmn-workbench/host-mcp';

const argValue = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
// the data folder of the app (the same place that Electron takes for the name "DMN Workbench")
const dataDir = join(process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), 'DMN Workbench');
const connectionFile = resolve(argValue('--connection') ?? join(dataDir, 'connection.json'));

// The skills: in the installed app next to the program, in the repository in their packages.
const shipped = join((process as { resourcesPath?: string }).resourcesPath ?? '', 'workbench', 'skills');
const repo = resolve(__dirname, '..', '..', '..');
const skillPlaces = existsSync(shipped) ? [shipped] : [join(repo, 'plugin', 'skills'), join(repo, 'packages', 'host-mcp', 'skills')];

void (async () => {
  // Only errors go to the error output. The normal output carries the protocol.
  let skills: LoadedSkills | undefined;
  try { skills = await loadSkills(skillPlaces); } catch (error) { console.error('The skills were not read:', error); }
  serveBridge({ connectionFile, version: HOST_VERSION, skills, onError: error => console.error('MCP:', error.message) });
})();
