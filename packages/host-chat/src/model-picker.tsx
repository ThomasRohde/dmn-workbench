import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

interface Folder {
  path: string;
  parent: string;
  items: { path: string; name: string; folder: boolean }[];
}
interface Picker<T> {
  recent: () => Promise<string[]>;
  browse: (folder?: string) => Promise<Folder>;
  open: (path?: string) => Promise<T>;
  cancel: boolean;
}

export function chooseModel<T>(options: Picker<T>): Promise<T | null> {
  const root = document.getElementById('host-picker')!;
  return new Promise(resolve => {
    const done = (value: T | null) => { render(null, root); resolve(value); };
    render(<ModelPicker {...options} done={done} />, root);
  });
}

function ModelPicker<T>({ recent, browse, open, cancel, done }: Picker<T> & { done: (value: T | null) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [recents, setRecents] = useState<string[]>([]);
  const [folder, setFolder] = useState<Folder | null>(null);
  const [path, setPath] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    dialog.current!.showModal();
    let active = true;
    recent().then(rows => { if (active) setRecents(rows); }, e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, []);
  async function run(task: () => Promise<void>) {
    setError(''); setBusy(true);
    try { await task(); } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  const visit = (target?: string) => run(async () => {
    const listing = await browse(target);
    setFolder(listing); setPath(listing.path);
  });
  const select = (target?: string) => run(async () => done(await open(target)));
  const go = () => { const target = path.trim(); if (/\.dmn$/i.test(target)) void select(target); else void visit(target || undefined); };
  return <dialog ref={dialog} class="host-picker" aria-labelledby="picker-title"
    onCancel={e => { e.preventDefault(); if (cancel && !busy) done(null); }}>
    <header><h1 id="picker-title">{folder ? 'Open model' : 'DMN Workbench'}</h1>
      {cancel && <button class="btn sm" disabled={busy} onClick={() => done(null)}>Cancel</button>}</header>
    <fieldset disabled={busy}>
      {folder ? <>
        {/* Not a form: a host can show this page in a sandboxed frame without allow-forms, and then a submit does nothing. */}
        <div>
          <label for="model-path">Folder or .dmn file</label>
          <div class="picker-path"><input id="model-path" value={path} onInput={e => setPath(e.currentTarget.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } }} />
            <button type="button" class="btn sm" onClick={go}>Open</button></div>
        </div>
        <div class="picker-nav"><button class="btn sm" onClick={() => setFolder(null)}>Back to models</button>
          <button class="btn sm" disabled={folder.parent === folder.path} onClick={() => visit(folder.parent)}>Parent folder</button></div>
        <ul aria-label="Folders and DMN files">{folder.items.map(item => <li key={item.path}>
          <button onClick={() => item.folder ? visit(item.path) : select(item.path)}>{item.name}<small>{item.folder ? 'Folder' : 'DMN'}</small></button>
        </li>)}</ul>
        {!folder.items.length && <p>No folders or DMN files here.</p>}
      </> : <>
        <button class="btn primary" onClick={() => visit()}>Open model</button>
        <h2>Recent models</h2>
        {recents.length ? <ul aria-label="Recent models">{recents.map(p => <li key={p}>
          <button title={p} onClick={() => select(p)}>{p}</button>
        </li>)}</ul> : <p>Your recently opened model files appear here.</p>}
        <h2>Example</h2>
        <button class="btn" onClick={() => select()}>Loan pre-approval</button>
      </>}
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </dialog>;
}
