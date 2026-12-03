/**
 * The start of the built extension (plugin/extensions/dmn-workbench/extension.mjs, so build first) with a
 * stand-in for the Copilot SDK. The Copilot app has two shapes of the SDK:
 *   - 1.5 and later: the package @microsoft/copilot-sdk, and joinSession({ canvases: { definitions: [...] } });
 *   - before 1.5:    the package @github/copilot-sdk, and joinSession({ canvases: [...] }).
 * Each stand-in refuses the shape of the other one, as the real SDK does. The extension must register its canvas
 * with both.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { ACTIONS } from '@dmn-workbench/host-core';

const here = dirname(fileURLToPath(import.meta.url));
const built = resolve(here, '../../../plugin/extensions/dmn-workbench/extension.mjs');
const dirs: string[] = [];
afterAll(() => { for (const dir of dirs) rmSync(dir, { recursive: true, force: true }); });

type Shape = 'new' | 'old';
const PACKAGE: Record<Shape, string> = { new: '@microsoft/copilot-sdk', old: '@github/copilot-sdk' };
/** The SDK stand-in: it writes what joinSession got to a file, and throws on the shape of the other SDK. */
const stub = (shape: Shape, out: string) => `
import { writeFileSync } from 'node:fs';
export const createCanvas = definition => ({ ...definition, made: true });
export async function joinSession(options) {
  const canvases = options.canvases;
  ${shape === 'old'
    ? "if (!Array.isArray(canvases)) throw new TypeError('canvases is not iterable');\n  const list = canvases;"
    : "if (Array.isArray(canvases) || !Array.isArray(canvases?.definitions)) throw new TypeError('canvases.definitions must be a list');\n  const list = canvases.definitions;"}
  writeFileSync(${JSON.stringify(out)}, JSON.stringify({ sdk: ${JSON.stringify(shape)}, canvases: list.map(canvas => ({ id: canvas.id, made: canvas.made, actions: canvas.actions.map(action => action.name), handlers: canvas.actions.every(action => typeof action.handler === 'function'), open: typeof canvas.open, onClose: typeof canvas.onClose })) }));
  return { on() {}, workingDirectory: process.cwd() };
}
`;

/** Start the extension in a folder that has only the given SDK packages. */
function start(shapes: Shape[]) {
  const dir = mkdtempSync(join(tmpdir(), 'dmnwb-sdk-'));
  dirs.push(dir);
  const out = join(dir, 'joined.json');
  mkdirSync(join(dir, 'extension'));
  cpSync(built, join(dir, 'extension', 'extension.mjs'));
  for (const shape of shapes) {
    const pkg = join(dir, 'node_modules', ...PACKAGE[shape].split('/'));
    mkdirSync(pkg, { recursive: true });
    writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: PACKAGE[shape], version: '0.0.0', type: 'module', exports: { './extension': './extension.js' } }));
    writeFileSync(join(pkg, 'extension.js'), stub(shape, out));
  }
  const run = spawnSync(process.execPath, [join(dir, 'extension', 'extension.mjs')], { cwd: dir, encoding: 'utf8', timeout: 20000 });
  let joined: { sdk: Shape; canvases: { id: string; made: boolean; actions: string[]; handlers: boolean; open: string; onClose: string }[] } | null = null;
  try { joined = JSON.parse(readFileSync(out, 'utf8')); } catch { /* joinSession was not reached */ }
  return { status: run.status, stderr: run.stderr, joined };
}
const registered = { id: 'dmn-workbench', made: true, actions: ACTIONS.map(action => action.name), handlers: true, open: 'function', onClose: 'function' };

describe('the start of the extension', () => {
  it('with the SDK of Copilot app 1.5 and later: the canvases go in as { definitions }', () => {
    const { status, stderr, joined } = start(['new']);
    expect(stderr).toBe('');
    expect(status).toBe(0);
    expect(joined).toEqual({ sdk: 'new', canvases: [registered] });
  });
  it('with the SDK of a Copilot app before 1.5: the other package name, and the canvases as a list', () => {
    const { status, stderr, joined } = start(['old']);
    expect(stderr).toBe('');
    expect(status).toBe(0);
    expect(joined).toEqual({ sdk: 'old', canvases: [registered] });
  });
  it('with both packages there, the new one is used', () => {
    expect(start(['new', 'old']).joined?.sdk).toBe('new');
  });
  it('with no SDK, the start fails and names the package', () => {
    const { status, stderr, joined } = start([]);
    expect(status).not.toBe(0);
    expect(joined).toBeNull();
    expect(stderr).toContain('copilot-sdk');
  });
});
