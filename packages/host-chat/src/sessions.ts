import { randomUUID } from 'node:crypto';

export interface Request { id: string; action: string; input: Record<string, unknown> }
interface Pending {
  request: Request;
  delivered: boolean;
  start(): void;
  finish(value: unknown, error?: string): void;
}
interface Editor {
  key: string;
  source: 'file' | 'loan' | 'local';
  path?: string;
  lastSeen: number;
  pending: Pending[];
  waiters: Set<() => void>;
}

/** One live page owns each queue. The chat sees its id, only the iframe receives its key. */
export class Sessions {
  private editors = new Map<string, Editor>();

  open(source: Editor['source'], path?: string) {
    this.expire();
    const id = randomUUID(), key = randomUUID();
    this.editors.set(id, { key, source, path, lastSeen: Date.now(), pending: [], waiters: new Set() });
    return { editorId: id, key };
  }

  private expire() {
    for (const [id, editor] of this.editors) {
      if (Date.now() - editor.lastSeen < 60_000) continue;
      this.remove(id, editor);
    }
  }

  private remove(id: string, editor: Editor) {
    for (const job of [...editor.pending]) job.finish(null, 'The editor disconnected.');
    for (const wake of editor.waiters) wake();
    this.editors.delete(id);
  }

  close(id: string, key: string) { this.remove(id, this.authenticate(id, key)); }

  private editor(id: string) {
    this.expire();
    const editor = this.editors.get(id);
    if (!editor) throw new Error('This editor is closed. Open the file and ask again from its workbench.');
    return editor;
  }

  /** Every open editor with the model that it has open. */
  open_editors() {
    this.expire();
    return [...this.editors].flatMap(([id, editor]) => editor.path ? [{ id, path: editor.path }] : []);
  }

  /** The model that an editor has open, for an action of the assistant (it has the id only). */
  pathOf(id: string) {
    const { path } = this.editor(id);
    if (!path) throw new Error('This editor has no model open.');
    return path;
  }

  authenticate(id: string, key: string) {
    const editor = this.editor(id);
    if (editor.key !== key) throw new Error('Invalid editor connection.');
    editor.lastSeen = Date.now();
    return editor;
  }

  async next(id: string, key: string): Promise<Request | null> {
    const editor = this.authenticate(id, key);
    if (!editor.pending.length || editor.pending[0].delivered) {
      await new Promise<void>(resolve => {
        const wake = () => { clearTimeout(timer); editor.waiters.delete(wake); resolve(); };
        const timer = setTimeout(wake, 12_000);
        editor.waiters.add(wake);
      });
    }
    const job = editor.pending[0];
    if (!job || job.delivered) return null;
    job.delivered = true;
    return job.request;
  }

  call(id: string, action: string, input: Record<string, unknown>) {
    const editor = this.editor(id);
    if (editor.pending.length >= 16) throw new Error('The editor is busy. Retry when the current requests complete.');
    return new Promise<unknown>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout>;
      const finish = (value: unknown, error?: string) => {
        clearTimeout(timer);
        editor.pending = editor.pending.filter(item => item !== job);
        editor.pending[0]?.start();
        for (const wake of editor.waiters) wake();
        if (error) reject(new Error(error)); else resolve(value);
      };
      const start = () => { timer = setTimeout(() => finish(null, 'The editor did not reply. Check proposal status before retrying.'), 20_000); };
      const job = { request: { id: randomUUID(), action, input }, delivered: false, start, finish };
      editor.pending.push(job);
      if (editor.pending.length === 1) {
        start();
        for (const wake of editor.waiters) wake();
      }
    });
  }

  reply(id: string, key: string, requestId: string, result: unknown, error?: string) {
    const editor = this.editor(id);
    const job = editor.pending[0];
    if (editor.key !== key || job?.request.id !== requestId) throw new Error('This request has expired.');
    job.finish(result, error);
  }
}
