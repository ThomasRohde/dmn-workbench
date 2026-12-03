/**
 * The actions for the MCP server, for the whole run of the app. The MCP server starts once and keeps its address.
 * The workbench behind it changes: the user opens a folder, closes it, opens another one. So each call goes to
 * the workbench that is open at that moment.
 */
import { ACTIONS, type Action } from '@dmn-workbench/host-core';
import type { ActionSource } from '@dmn-workbench/host-mcp';

export interface ActiveWorkbench {
  actions: Record<string, (input?: any) => Promise<unknown>>;
  onPageState(listener: () => void): () => void;
}

export const NO_FOLDER = 'No folder is open in DMN Workbench. Ask the user to open a folder there (File, Open folder). Then call the action again.';

export interface SwitchingSource extends ActionSource {
  /** Give the workbench that is open now, or null when no folder is open. */
  use(workbench: ActiveWorkbench | null): void;
}

export function switchingSource(): SwitchingSource {
  let current: ActiveWorkbench | null = null;
  let stop: (() => void) | null = null;
  const listeners = new Set<() => void>();
  const tell = () => { for (const listener of [...listeners]) { try { listener(); } catch { /* a listener must not stop the others */ } } };
  return {
    actionList: ACTIONS.map(action => ({
      ...action,
      async run(input?: unknown) {
        if (!current) throw new Error(NO_FOLDER);
        return current.actions[action.name](input ?? {});
      },
    })) as Action[],
    onPageState(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    use(workbench) {
      stop?.();
      current = workbench;
      stop = workbench ? workbench.onPageState(tell) : null;
      // another folder: what a client has of the open model is old
      tell();
    },
  };
}
