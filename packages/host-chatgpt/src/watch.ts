/**
 * Tells when a model, a tests file or a wizard sidecar changes in a folder that an editor has open, so that the page
 * can read the file again. Only the folder itself is watched, not the folders below it.
 */
import { watch, type FSWatcher } from 'node:fs';
import { isTextFile } from '@dmn-workbench/host-core';

export class FolderWatch {
  private watchers = new Map<string, FSWatcher>();
  /** `stillOpen`: false when no editor has a model of the folder open any more. The watch of that folder then ends. */
  constructor(private changed: (root: string, name: string) => void, private stillOpen: (root: string) => boolean) {}

  add(root: string) {
    if (this.watchers.has(root)) return;
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const end = () => { watcher.close(); this.watchers.delete(root); for (const timer of timers.values()) clearTimeout(timer); };
    let watcher: FSWatcher;
    // A folder that cannot be watched (a network drive, for example) still works: the page then does not follow changes.
    try {
      watcher = watch(root, { persistent: false }, (_event, name) => {
        if (!this.stillOpen(root)) { end(); return; }
        if (typeof name !== 'string' || !isTextFile(name)) return;
        // a program writes a file in more than one step: tell one time, when the file is quiet
        clearTimeout(timers.get(name));
        timers.set(name, setTimeout(() => { timers.delete(name); this.changed(root, name); }, 200));
      });
    } catch { return; }
    watcher.on('error', end);
    this.watchers.set(root, watcher);
  }
}
