/**
 * What the workbench page keeps for the user: the layout of the tiles, the sizes of the panes, the last view and
 * the last model of a folder. The page keeps this in the store of the browser (localStorage). In a host that gives
 * the page a new address at each start (the canvas, the desktop app) that store starts empty each time. So such a
 * host names a file of the user, and the server keeps the entries there:
 *
 *   GET  view.js    a small script that the page runs before its own code. It puts the entries of the file into
 *                   the store, and later sends the entries when they change.
 *   POST api/view   the entries that changed on the page (`set`) and the keys that are gone (`remove`). The
 *                   server puts them into the file and keeps the other entries: two canvases share one file.
 *
 * The page itself knows nothing of this. Without a file (the dev server) the script does nothing.
 */
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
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
  replaceWith(part, file);
}

/** The errors of a rename on Windows while another program (a virus scanner, the search index) has the file open for a moment. */
const BUSY = new Set(['EPERM', 'EACCES', 'EBUSY']);
let waitCell: Int32Array | null = null;
const pause = (ms: number) => Atomics.wait((waitCell ??= new Int32Array(new SharedArrayBuffer(4))), 0, 0, ms);

/**
 * Puts the file `part` in the place of `file`. On Windows a rename fails when another program reads `file` at that
 * moment (Windows Defender scans a file that was just written), so on Windows a busy file gets some more tries, for at
 * most about half a second. On other systems these errors are real (no permission), so they go up at once. When the
 * rename fails, `part` is removed and the error goes up.
 */
export function replaceWith(part: string, file: string, rename: (from: string, to: string) => void = renameSync, tries = process.platform === 'win32' ? 10 : 1): void {
  for (let i = 1; ; i++) {
    try {
      rename(part, file);
      return;
    } catch (error) {
      if (i >= tries || !BUSY.has((error as NodeJS.ErrnoException).code ?? '')) {
        try { unlinkSync(part); } catch { /* gone already */ }
        throw error;
      }
      pause(10 * i);
    }
  }
}

/** The entries of the file with the changes of one page: `set` (key and text) and `remove` (keys). Other entries stay. */
export function mergeView(view: ViewStore, set: unknown, remove: unknown): ViewStore {
  const merged: ViewStore = { ...view, ...parseView(JSON.stringify(set ?? null) ?? null) };
  if (Array.isArray(remove)) for (const key of remove) if (typeof key === 'string') delete merged[key];
  return merged;
}

/** The script for the page. `entries` null: this host keeps no view, and the script does nothing. */
export function viewScript(entries: ViewStore | null): string {
  if (!entries) return '/* this host does not keep the view: the store of the browser is enough */\n';
  // the text is inside a script: no character may end the script or a line of it
  const saved = JSON.stringify(entries).replace(/[<>\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  return `(function () {
  try {
    var store = localStorage, saved = ${saved}, key;
    // what the file has, as far as this page knows: only the entries that differ from it are sent
    var known = Object.create(null);
    for (key in saved) { store.setItem(key, saved[key]); known[key] = saved[key]; }
    var read = function () { var all = Object.create(null); for (var i = 0; i < store.length; i++) { var k = store.key(i); if (k !== null) all[k] = store.getItem(k) || ''; } return all; };
    var busy = false;
    var send = function (leaving) {
      try {
        if (busy && leaving !== true) return;
        var now = read(), set = {}, remove = [], changes = 0, k;
        for (k in now) if (known[k] !== now[k]) { set[k] = now[k]; changes++; }
        for (k in known) if (!(k in now)) { remove.push(k); changes++; }
        if (!changes) return;
        var body = JSON.stringify({ set: set, remove: remove });
        busy = true;
        // The entries count as kept only when the host says so. After a fault they are sent again at the next turn.
        // "Too large" is final: the same entries would be too large again.
        fetch('api/view', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: leaving === true && body.length < 60000 }).then(function (answer) {
          busy = false;
          if (!answer.ok && answer.status !== 413) return;
          for (var k in set) known[k] = set[k];
          for (var i = 0; i < remove.length; i++) delete known[remove[i]];
        }, function () { busy = false; });
      } catch (e) { busy = false; }
    };
    setInterval(send, 1500);
    addEventListener('pagehide', function () { send(true); });
  } catch (e) { /* a page without a store: nothing to keep */ }
})();
`;
}
