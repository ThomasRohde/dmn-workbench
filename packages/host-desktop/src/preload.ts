/**
 * The bridge between the two pages of the app itself (the start page and the dialog "Connect an assistant") and
 * the main program. The workbench page comes from the local server and gets nothing: the bridge is there only
 * for a page that is a file of the app. The main program checks the sender of each call again.
 */
import { contextBridge, ipcRenderer } from 'electron';

if ((globalThis as { location?: { protocol: string } }).location?.protocol === 'file:') {
  contextBridge.exposeInMainWorld('desktop', {
    call: (name: string, ...args: unknown[]) => ipcRenderer.invoke('desktop', name, ...args),
    onChange: (listener: () => void) => { ipcRenderer.on('desktop:changed', () => listener()); },
  });
}
