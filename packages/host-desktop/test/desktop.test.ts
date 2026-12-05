/**
 * The parts of the desktop app that need no window: the settings file, the settings text for a client, and the
 * actions that go to the folder that is open at that moment.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACTIONS } from '@dmn-workbench/host-core';
import { clientConfigs, SERVER_KEY } from '../src/connect';
import { MAX_RECENT, addRecent, parseSettings, readSettings, removeRecent, writeSettings } from '../src/settings';
import { NO_FOLDER, switchingSource, type ActiveWorkbench } from '../src/source';
import { DAY, canUpdate, hashesOf, listHas, listName, listUrl, signatureFits, updateDue } from '../src/update';
import { generateKeyPairSync, sign } from 'node:crypto';

describe('the automatic update', () => {
  const now = 1_800_000_000_000;
  it('looks at the start at most one time each day, and not when the user turned it off', () => {
    expect(updateDue({ updateCheck: true }, now)).toBe(true);
    expect(updateDue({ updateCheck: true, lastUpdateCheck: now - DAY + 1000 }, now)).toBe(false);
    expect(updateDue({ updateCheck: true, lastUpdateCheck: now - DAY }, now)).toBe(true);
    expect(updateDue({ updateCheck: false }, now)).toBe(false);
    // a clock that was set back does not stop the check for ever
    expect(updateDue({ updateCheck: true, lastUpdateCheck: now + 5 * DAY }, now)).toBe(true);
  });
  it('is for the installed app on Windows and the AppImage on Linux', () => {
    expect(canUpdate('win32', {}, true)).toBe(true);
    expect(canUpdate('win32', {}, false)).toBe(false);
    expect(canUpdate('linux', { APPIMAGE: '/home/a/DMN-Workbench.AppImage' }, true)).toBe(true);
    // the deb package: the user installs the new file
    expect(canUpdate('linux', {}, true)).toBe(false);
    expect(canUpdate('darwin', {}, true)).toBe(false);
    expect(listName('win32')).toBe('latest.yml');
    expect(listName('linux')).toBe('latest-linux.yml');
    expect(listName('darwin')).toBeNull();
    expect(listUrl('1.1.1', 'latest.yml')).toBe('https://github.com/ThomasRohde/dmn-workbench/releases/download/v1.1.1/latest.yml');
  });
  const list = 'version: 1.1.1\nfiles:\n  - url: DMN-Workbench-Setup-1.1.1.exe\n    sha512: AAAA+/==\n    size: 100\npath: DMN-Workbench-Setup-1.1.1.exe\nsha512: AAAA+/==\nreleaseDate: \'2026-12-06T10:00:00.000Z\'\n';
  it('reads the hashes of an update list', () => {
    expect(hashesOf(list)).toEqual(['AAAA+/==', 'AAAA+/==']);
    expect(listHas(list, ['AAAA+/=='])).toBe(true);
    expect(listHas(list, ['AAAA+/==', 'BBBB'])).toBe(false);
    expect(listHas(list, [])).toBe(false);
    expect(listHas(list, [undefined])).toBe(false);
  });
  it('takes a list only with a signature of a key that it has', () => {
    const pair = generateKeyPairSync('ed25519');
    const other = generateKeyPairSync('ed25519');
    const key = (k: typeof pair) => k.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
    const signature = sign(null, Buffer.from(list), pair.privateKey).toString('base64') + '\n';
    expect(signatureFits(list, signature, [key(pair)])).toBe(true);
    expect(signatureFits(list, signature, [key(other), key(pair)])).toBe(true);
    expect(signatureFits(list, signature, [key(other)])).toBe(false);
    expect(signatureFits(list.replace('AAAA', 'AAAB'), signature, [key(pair)])).toBe(false);
    expect(signatureFits(list, signature, [])).toBe(false);
    expect(signatureFits(list, 'not a signature', [key(pair)])).toBe(false);
    expect(signatureFits(list, signature, ['not a key', key(pair)])).toBe(true);
  });
  it('the script of the release signs with the key of the secret', async () => {
    const pair = generateKeyPairSync('ed25519');
    const dir = mkdtempSync(join(tmpdir(), 'dmnwb-sign-'));
    try {
      const file = join(dir, 'latest.yml');
      writeFileSync(file, list);
      const { execFileSync } = await import('node:child_process');
      const script = join(__dirname, '..', '..', '..', 'scripts', 'sign-update.mjs');
      expect(execFileSync(process.execPath, [script, file], { env: { ...process.env, UPDATE_SIGNING_KEY: '' }, encoding: 'utf8' })).toMatch(/not signed/);
      execFileSync(process.execPath, [script, file], { env: { ...process.env, UPDATE_SIGNING_KEY: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string } });
      expect(signatureFits(list, readFileSync(file + '.sig', 'utf8'), [pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64')])).toBe(true);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('the settings', () => {
  it('a first start gives no folders, a new token and no port', () => {
    const settings = parseSettings(null);
    expect(settings.recent).toEqual([]);
    expect(settings.port).toBe(0);
    expect(settings.token).toMatch(/^[0-9a-f]{64}$/);
    expect(parseSettings(null).token).not.toBe(settings.token);
  });
  it('a file with a fault gives the defaults, and a part with a fault gives the default for that part', () => {
    expect(parseSettings('not json').recent).toEqual([]);
    expect(parseSettings('[1,2]').port).toBe(0);
    const token = 'ab'.repeat(32);
    const mixed = parseSettings(JSON.stringify({ recent: ['C:\\a', 7, '', 'C:\\b'], token, port: 70000, window: { width: 10, height: 10 } }));
    expect(mixed).toEqual({ recent: ['C:\\a', 'C:\\b'], token, tokenRequired: true, port: 0, theme: 'system', updateCheck: true });
    // the app looks for a new version at the start, unless the file says no
    expect(parseSettings(JSON.stringify({ updateCheck: false, lastUpdateCheck: 1700000000000 }))).toMatchObject({ updateCheck: false, lastUpdateCheck: 1700000000000 });
    expect(parseSettings(JSON.stringify({ updateCheck: 'no', lastUpdateCheck: 'x' })).lastUpdateCheck).toBeUndefined();
    // the theme is as the system has it, unless the file names another
    expect(parseSettings(JSON.stringify({ theme: 'dark' })).theme).toBe('dark');
    expect(parseSettings(JSON.stringify({ theme: 'blue' })).theme).toBe('system');
    // the token is asked for, unless the file says no
    expect(parseSettings(JSON.stringify({ tokenRequired: false })).tokenRequired).toBe(false);
    expect(parseSettings(JSON.stringify({ tokenRequired: 'no' })).tokenRequired).toBe(true);
    expect(parseSettings(JSON.stringify({ token: 'short' })).token).toMatch(/^[0-9a-f]{64}$/);
  });
  it('keeps the place of the window', () => {
    expect(parseSettings(JSON.stringify({ window: { width: 1200.4, height: 800, x: 10, y: 20, maximized: true } })).window).toEqual({ width: 1200, height: 800, x: 10, y: 20, maximized: true });
    expect(parseSettings(JSON.stringify({ window: { width: 1200, height: 800 } })).window).toEqual({ width: 1200, height: 800 });
  });
  it('is written and read again as it was', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmnwb-settings-'));
    try {
      const file = join(dir, 'deep', 'settings.json');
      const settings = { recent: ['C:\\models'], token: 'cd'.repeat(32), tokenRequired: false, port: 51234, theme: 'light' as const, window: { width: 1000, height: 700 }, updateCheck: false, lastUpdateCheck: 1700000000000 };
      writeSettings(file, settings);
      expect(readSettings(file)).toEqual(settings);
      expect(readFileSync(file, 'utf8').endsWith('}\n')).toBe(true);
      writeFileSync(file, '{ broken');
      expect(readSettings(file).recent).toEqual([]);
      expect(readSettings(join(dir, 'none.json')).port).toBe(0);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it('the last folder is first in the list, once, and the list has an end', () => {
    expect(addRecent(['C:\\a', 'C:\\b'], 'C:\\b')).toEqual(['C:\\b', 'C:\\a']);
    expect(addRecent(['C:\\Models\\'], 'c:\\models')).toEqual(['c:\\models']);
    const many = Array.from({ length: 12 }, (_, i) => `C:\\f${i}`).reduce(addRecent, [] as string[]);
    expect(many).toHaveLength(MAX_RECENT);
    expect(many[0]).toBe('C:\\f11');
    expect(removeRecent(['C:\\a', 'C:\\b'], 'c:\\A')).toEqual(['C:\\b']);
  });
});

describe('the settings text for a client', () => {
  const connection = { url: 'http://127.0.0.1:51234/mcp', token: 'ef'.repeat(32) };
  const bridge = { command: 'C:\\Program Files\\DMN Workbench\\DMN Workbench.exe', args: ['C:\\app\\bridge.cjs'] };
  const configs = clientConfigs(connection, bridge);
  const started = { type: 'stdio', command: bridge.command, args: bridge.args, env: { ELECTRON_RUN_AS_NODE: '1' } };
  it('the forms for VS Code and for other programs start the bridge, with no address and no token', () => {
    expect(configs.map(config => config.id)).toEqual(['vscode', 'other', 'address']);
    expect(JSON.parse(configs[0].text)).toEqual({ servers: { [SERVER_KEY]: started } });
    expect(JSON.parse(configs[1].text)).toEqual({ mcpServers: { [SERVER_KEY]: { ...started, tools: ['*'] } } });
    for (const config of configs.slice(0, 2)) { expect(config.text).not.toContain(connection.token); expect(config.text).not.toContain('51234'); }
  });
  it('the form by address has the address and the token, and says so', () => {
    expect(JSON.parse(configs[2].text)).toEqual({ mcpServers: { [SERVER_KEY]: { type: 'http', url: connection.url, headers: { Authorization: `Bearer ${connection.token}` } } } });
    expect(configs[2].where).toMatch(/token/);
  });
  it('with the token switched off, the form by address has the address only', () => {
    const open = clientConfigs({ ...connection, tokenRequired: false }, bridge);
    expect(JSON.parse(open[2].text)).toEqual({ mcpServers: { [SERVER_KEY]: { type: 'http', url: connection.url } } });
    expect(JSON.stringify(open)).not.toContain(connection.token);
    expect(open[2].where).toMatch(/switched off/);
  });
  it('no text names Copilot', () => {
    expect(JSON.stringify(configs)).not.toMatch(/copilot/i);
  });
});

describe('the actions for the MCP server', () => {
  const bench = (answer: string) => {
    const listeners = new Set<() => void>();
    const workbench: ActiveWorkbench = {
      actions: Object.fromEntries(ACTIONS.map(action => [action.name, async (input?: unknown) => ({ answer, action: action.name, input })])),
      onPageState(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    };
    return { workbench, listeners };
  };
  it('has every action, with its description', () => {
    const source = switchingSource();
    expect(source.actionList.map(action => action.name)).toEqual(ACTIONS.map(action => action.name));
    expect(source.actionList[0].description).toBe(ACTIONS[0].description);
  });
  it('with no folder open, each action says what the user must do', async () => {
    const source = switchingSource();
    for (const action of source.actionList) await expect(action.run({})).rejects.toThrow(NO_FOLDER);
    expect(NO_FOLDER).not.toMatch(/copilot|canvas/i);
  });
  it('a call goes to the workbench that is open at that moment', async () => {
    const source = switchingSource();
    const summary = source.actionList.find(action => action.name === 'get_model_summary')!;
    source.use(bench('first').workbench);
    expect(await summary.run({ a: 1 })).toEqual({ answer: 'first', action: 'get_model_summary', input: { a: 1 } });
    source.use(bench('second').workbench);
    expect(await summary.run()).toEqual({ answer: 'second', action: 'get_model_summary', input: {} });
    source.use(null);
    await expect(summary.run()).rejects.toThrow(NO_FOLDER);
  });
  it('a listener hears a change of the page, and a change of the folder', () => {
    const source = switchingSource();
    let heard = 0;
    const stop = source.onPageState!(() => { heard++; });
    const first = bench('first');
    source.use(first.workbench);
    expect(heard).toBe(1);
    for (const listener of first.listeners) listener();
    expect(heard).toBe(2);
    const second = bench('second');
    source.use(second.workbench);
    expect(heard).toBe(3);
    // the workbench before is not heard any more
    expect(first.listeners.size).toBe(0);
    for (const listener of second.listeners) listener();
    expect(heard).toBe(4);
    stop();
    source.use(null);
    expect(heard).toBe(4);
  });
});
