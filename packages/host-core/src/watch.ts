/**
 * Tells a host when a file of the workspace changes on disk.
 */
import { watch, type FSWatcher } from 'node:fs';
import { sep } from 'node:path';
import { SKIP_DIRS, isTextFile, walkFiles } from './files';

const POLL_MS = 1500;

export interface FileWatcher {
  /** How the files are watched now. */
  mode(): 'poll' | 'watch' | 'off';
  close(): void;
}

/**
 * Tell `onChange(path)` when a model or test file changes on disk. Uses fs.watch where the platform
 * can watch a folder tree, and looks at the change times every 1.5 seconds where it cannot.
 */
export function watchFiles(root: string, mode: string, onChange: (path: string) => void): FileWatcher {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const later = (rel: string) => {
    clearTimeout(timers.get(rel));
    timers.set(rel, setTimeout(() => { timers.delete(rel); onChange(rel); }, 150));
  };
  let watcher: FSWatcher | null = null, poll: ReturnType<typeof setInterval> | null = null, closed = false;
  const startPolling = () => {
    if (poll || closed) return;
    let known: Map<string, number> | null = null, busy = false;
    const scan = async () => {
      if (busy) return;
      busy = true;
      try {
        const now = new Map((await walkFiles(root)).map(f => [f.path, f.mtime]));
        if (known) {
          for (const [rel, mtime] of now) if (known.get(rel) !== mtime) onChange(rel);
          for (const rel of known.keys()) if (!now.has(rel)) onChange(rel);
        }
        known = now;
      } finally { busy = false; }
    };
    scan();
    poll = setInterval(scan, POLL_MS);
    poll.unref?.();
  };
  // On Linux, fs.watch of a folder tree does not report every change of a file in a sub-folder (seen in CI),
  // so the change times are used there. "--watch watch" asks for fs.watch all the same.
  if (mode === 'poll' || (mode !== 'watch' && process.platform === 'linux')) startPolling();
  else {
    try {
      watcher = watch(root, { recursive: true }, (_type, name) => {
        if (!name) return;
        const rel = String(name).split(sep).join('/');
        if (!isTextFile(rel) || rel.split('/').some(part => SKIP_DIRS.has(part))) return;
        later(rel);
      });
      watcher.on('error', () => { try { watcher?.close(); } catch { /* closed already */ } watcher = null; startPolling(); });
    } catch { startPolling(); } // for example: recursive watching is not supported on this platform
  }
  return {
    mode: () => (poll ? 'poll' : watcher ? 'watch' : 'off'),
    close() { closed = true; try { watcher?.close(); } catch { /* ignore */ } if (poll) clearInterval(poll); for (const t of timers.values()) clearTimeout(t); },
  };
}
