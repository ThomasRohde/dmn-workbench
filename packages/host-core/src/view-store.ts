/**
 * What the workbench page keeps for the user: the layout of the tiles, the sizes of the panes, the last view and
 * the last model of a folder. The page keeps this in the store of the browser (localStorage). In a host that gives
 * the page a new address at each start (the canvas, the desktop app) that store starts empty each time. So such a
 * host names a file of the user, and the server keeps the entries there:
 *
 *   GET  view.js    a small script that the page runs before its own code. It puts the entries of the file into
 *                   the store, and later sends the entries when they change.
 *   POST api/view   the entries of the page, to write to the file.
 *
 * The page itself knows nothing of this. Without a file (the dev server) the script does nothing.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export type ViewStore = Record<string, string>;
export const MAX_VIEW_BYTES = 512 * 1024;
const MAX_VIEW_KEYS = 400;

/** The entries from a text. A text with a fault, or one that is too large, gives no entries. */
export function parseView(text: string | null): ViewStore {
  const view: ViewStore = {};
  if (!text || text.length > MAX_VIEW_BYTES) return view;
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return view; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return view;
  for (const [key, value] of Object.entries(raw).slice(0, MAX_VIEW_KEYS)) if (key.length <= 300 && typeof value === 'string') view[key] = value;
  return view;
}

export function readView(file: string): ViewStore {
  try { return parseView(readFileSync(file, 'utf8')); } catch { return {}; }
}

/** Write the file in one step, so that a stop in the middle leaves the old file. */
export function writeView(file: string, view: ViewStore): void {
  mkdirSync(dirname(file), { recursive: true });
  const part = `${file}.${process.pid}.part`;
  writeFileSync(part, JSON.stringify(view, null, 2) + '\n', { mode: 0o600 });
  renameSync(part, file);
}

/** The script for the page. `entries` null: this host keeps no view, and the script does nothing. */
export function viewScript(entries: ViewStore | null): string {
  if (!entries) return '/* this host does not keep the view: the store of the browser is enough */\n';
  // the text is inside a script: no character may end the script or a line of it
  const saved = JSON.stringify(entries).replace(/[<>\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  return `(function () {
  try {
    var store = localStorage, saved = ${saved};
    for (var key in saved) store.setItem(key, saved[key]);
    var read = function () { var all = {}; for (var i = 0; i < store.length; i++) { var k = store.key(i); if (k !== null) all[k] = store.getItem(k) || ''; } return JSON.stringify(all); };
    var last = read();
    var send = function (leaving) {
      try {
        var now = read();
        if (now === last) return;
        last = now;
        fetch('api/view', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"entries":' + now + '}', keepalive: leaving === true && now.length < 60000 }).catch(function () {});
      } catch (e) { /* the store cannot be read: nothing to keep */ }
    };
    setInterval(send, 1500);
    addEventListener('pagehide', function () { send(true); });
  } catch (e) { /* a page without a store: nothing to keep */ }
})();
`;
}
