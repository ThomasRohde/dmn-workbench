/**
 * The host core alone, without a host around it: the file rules, the list of actions, and a workbench that is
 * started with the options that a host gives (its UI folder and its assistant).
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACTIONS, HOST_VERSION, MAX_VIEW_BYTES, cleanRoot, insideRoot, listModels, mergeView, modelHead, parseView, readView, replaceWith, startWorkbench, viewScript, writeView, type Workbench } from '../src/index';

let workspace = '';
let ui = '';
const open: Workbench[] = [];

beforeAll(() => {
  workspace = cleanRoot(mkdtempSync(join(tmpdir(), 'dmnwb-core-')));
  ui = cleanRoot(mkdtempSync(join(tmpdir(), 'dmnwb-core-ui-')));
  writeFileSync(join(workspace, 'loan.dmn'), '<definitions name="Loan" namespace="urn:loan"/>');
  writeFileSync(join(workspace, 'loan.tests.yaml'), 'cases: []\n');
  mkdirSync(join(workspace, 'node_modules'));
  writeFileSync(join(workspace, 'node_modules', 'other.dmn'), '<definitions/>');
  writeFileSync(join(ui, 'index.html'), '<!doctype html><title>the UI of the host</title>');
});

afterAll(() => {
  for (const w of open) w.close();
  for (const dir of [workspace, ui]) if (dir) rmSync(dir, { recursive: true, force: true });
});

describe('the file rules', () => {
  it('a path must stay inside the workspace and be a workbench file', async () => {
    await expect(insideRoot(workspace, 'loan.dmn', { mustExist: true })).resolves.toBe(join(workspace, 'loan.dmn'));
    await expect(insideRoot(workspace, '../outside.dmn')).rejects.toMatchObject({ status: 400 });
    await expect(insideRoot(workspace, 'notes.txt')).rejects.toMatchObject({ status: 400 });
    await expect(insideRoot(workspace, 'node_modules/other.dmn', { mustExist: true })).rejects.toMatchObject({ status: 400 });
    await expect(insideRoot(workspace, 'missing.dmn', { mustExist: true })).rejects.toMatchObject({ status: 404 });
    await expect(insideRoot(workspace, '')).rejects.toMatchObject({ status: 400 });
  });
  it('lists the models with their test and wizard files', async () => {
    expect(await listModels(workspace)).toEqual([{ path: 'loan.dmn', hasTests: true, hasSidecar: false }]);
  });
  it('takes a tests file and a sidecar that end in .yml, when the .yaml file is not there', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmnwb-yml-'));
    try {
      for (const name of ['a.dmn', 'a.tests.yml', 'a.wizard.yml', 'b.dmn', 'b.tests.yml', 'b.tests.yaml']) writeFileSync(join(dir, name), '');
      expect(await listModels(dir)).toEqual([
        { path: 'a.dmn', hasTests: true, hasSidecar: true, testsFile: 'a.tests.yml', sidecarFile: 'a.wizard.yml' },
        { path: 'b.dmn', hasTests: true, hasSidecar: false },
      ]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it('reads the name and the namespace of a model from its root element', () => {
    expect(modelHead('<?xml version="1.0"?><!-- <definitions name="no"/> --><dmn:definitions name="A &amp; B" namespace=\'urn:x\'>')).toEqual({ namespace: 'urn:x', name: 'A & B' });
    expect(modelHead('<other/>')).toEqual({ namespace: '', name: '' });
  });
});

describe('the actions for an assistant', () => {
  it('each action has a name of its own, a group and a description', () => {
    expect(new Set(ACTIONS.map(a => a.name)).size).toBe(ACTIONS.length);
    for (const a of ACTIONS) {
      expect(['Build', 'Check', 'Test', 'Explain']).toContain(a.group);
      expect(a.description.length).toBeGreaterThan(20);
    }
  });
});

/** Each part of a schema, with the way to it: the schema itself, its properties, its items and the forms of an "anyOf". */
function schemaParts(schema: any, at: string, out: { at: string; part: any }[] = []): { at: string; part: any }[] {
  out.push({ at, part: schema });
  for (const [name, part] of Object.entries(schema.properties ?? {})) schemaParts(part, `${at}.${name}`, out);
  if (schema.items) schemaParts(schema.items, `${at}[]`, out);
  if (schema.additionalProperties && typeof schema.additionalProperties === 'object') schemaParts(schema.additionalProperties, `${at}{}`, out);
  (schema.anyOf ?? []).forEach((part: any, i: number) => schemaParts(part, `${at}|${i}`, out));
  return out;
}

describe('the input schemas of the actions, for every client', () => {
  const parts = ACTIONS.flatMap(a => (a.inputSchema ? schemaParts(a.inputSchema, a.name) : []));
  it('no part has a list of types: more than one form is an "anyOf"', () => {
    expect(parts.filter(p => Array.isArray(p.part.type)).map(p => p.at)).toEqual([]);
  });
  it('each part says its type, or the forms it can have', () => {
    expect(parts.filter(p => typeof p.part.type !== 'string' && !Array.isArray(p.part.anyOf)).map(p => p.at)).toEqual([]);
  });
  it('each form of an "anyOf" has a type of its own, and uses no other word for a choice', () => {
    expect(parts.filter(p => 'oneOf' in p.part || 'allOf' in p.part || 'not' in p.part).map(p => p.at)).toEqual([]);
    expect(parts.filter(p => Array.isArray(p.part.anyOf) && 'type' in p.part).map(p => p.at)).toEqual([]);
  });
  it('the input of an action is an object', () => {
    expect(ACTIONS.filter(a => a.inputSchema && a.inputSchema.type !== 'object').map(a => a.name)).toEqual([]);
  });
});

/** The fields of each operation, read from the text that describes the operations to the assistant. */
function operationFields(text: string, known: string[]): Record<string, string[]> {
  const found: Record<string, string[]> = {};
  const re = /([a-z_]+) \{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (!known.includes(m[1])) continue;
    let depth = 1, top = '';
    for (let i = re.lastIndex; i < text.length && depth; i++) {
      const ch = text[i];
      if ('{[('.includes(ch)) depth++; else if ('}])'.includes(ch)) depth--;
      top += depth === 1 && !'}])'.includes(ch) ? ch : ' ';
    }
    found[m[1]] = [...(found[m[1]] ?? []), ...top.split(',').map(t => /^\s*([A-Za-z]+)/.exec(t)?.[1]).filter((f): f is string => !!f)];
  }
  return found;
}

describe('the operations of propose_change', () => {
  const operations = (ACTIONS.find(a => a.name === 'propose_change')!.inputSchema as any).properties.operations;
  const names: string[] = operations.items.properties.op.enum;
  const fields = operationFields(operations.description, names);

  it('describes every operation of the list', () => {
    expect(names.filter(n => !fields[n])).toEqual([]);
  });
  it('has every field of every operation in the schema, so that a typed client can send it', () => {
    const properties = Object.keys(operations.items.properties);
    const missing = Object.fromEntries(Object.entries(fields).map(([op, list]) => [op, list.filter(f => !properties.includes(f))]).filter(([, list]) => list.length));
    expect(missing).toEqual({});
    expect(fields.set_description).toEqual(['element', 'description', 'question']);
  });
});

describe('a workbench with the options of a host', () => {
  const asked: { prompt: string; title: string }[] = [];
  let bench: Workbench;
  const get = async (path: string) => { const r = await fetch(bench.url + path); return { status: r.status, text: await r.text() }; };

  beforeAll(async () => {
    bench = await startWorkbench({
      root: workspace, uiDir: ui, compilerPlaces: [], base: '/secret/', pageWaitMs: 300,
      assistant: { name: 'Test assistant', connected: () => true, async ask(prompt, about) { asked.push({ prompt, title: about.title }); return 'the answer'; } },
    });
    open.push(bench);
  });

  it('serves the UI of the host under the base path only', async () => {
    expect(bench.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/secret\/$/);
    expect((await get('')).text).toContain('the UI of the host');
    expect((await fetch(bench.url.replace('/secret/', '/'))).status).toBe(404);
  });
  it('says what it is', async () => {
    const info = JSON.parse((await get('api/info')).text);
    expect(info).toMatchObject({ workspace, dev: false, version: HOST_VERSION, copilot: true, assistant: 'copilot', wizardCompiler: false });
  });
  it('tells the page the kind of assistant that the host names', async () => {
    for (const kind of ['mcp', 'none'] as const) {
      const other = await startWorkbench({ root: workspace, uiDir: ui, compilerPlaces: [], assistantKind: kind });
      try { expect(((await (await fetch(other.url + 'api/info')).json()) as { assistant: string }).assistant).toBe(kind); } finally { other.close(); }
    }
  });
  it('keeps the view of the user in the file that the host names, and gives it to the page', async () => {
    // without a file: a script that does nothing, and nothing to write to
    expect((await get('view.js')).text).not.toContain('localStorage');
    expect((await fetch(bench.url + 'api/view', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"entries":{}}' })).status).toBe(404);
    const dir = mkdtempSync(join(tmpdir(), 'dmnwb-view-'));
    const file = join(dir, 'deep', 'view.json');
    const own = await startWorkbench({ root: workspace, uiDir: ui, compilerPlaces: [], viewFile: file });
    try {
      const send = (body: unknown) => fetch(own.url + 'api/view', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      expect(await (await fetch(own.url + 'view.js')).text()).toContain('saved = {}');
      expect((await send({ set: { 'dmn-workbench.tiles': '0', 'dmnwb.view': 'split', n: 7, text: '</script><b>' } })).status).toBe(200);
      expect(readView(file)).toEqual({ 'dmn-workbench.tiles': '0', 'dmnwb.view': 'split', text: '</script><b>' });
      const page = await fetch(own.url + 'view.js');
      expect(page.headers.get('content-type')).toContain('text/javascript');
      const script = await page.text();
      expect(script).toContain('"dmn-workbench.tiles":"0"');
      expect(script).not.toContain('</script>');

      // The script in a page. It puts the entries into the store, and sends only what changed.
      const store = new Map<string, string>();
      const turns: (() => void)[] = [];
      const sent: { set: Record<string, string>; remove: string[] }[] = [];
      let answer: () => Promise<{ ok: boolean; status: number }> = () => Promise.resolve({ ok: true, status: 200 });
      const local = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size; } };
      new Function('localStorage', 'setInterval', 'addEventListener', 'fetch', script)(local, (run: () => void) => { turns.push(run); }, () => {}, (_url: string, init: { body: string }) => { sent.push(JSON.parse(init.body)); return answer(); });
      const turn = async () => { turns[0](); await new Promise(done => setTimeout(done, 0)); };
      expect(Object.fromEntries(store)).toEqual({ 'dmn-workbench.tiles': '0', 'dmnwb.view': 'split', text: '</script><b>' });
      await turn();
      expect(sent).toEqual([]);
      store.set('dmnwb.view', 'map'); store.delete('text'); store.set('dmnwb.file:A', 'a.dmn');
      // the host does not answer, and then answers with a fault: the same changes are sent again
      answer = () => Promise.reject(new Error('no network'));
      await turn();
      answer = () => Promise.resolve({ ok: false, status: 500 });
      await turn();
      answer = () => Promise.resolve({ ok: true, status: 200 });
      await turn();
      await turn();
      expect(sent).toHaveLength(3);
      expect(sent[2]).toEqual({ set: { 'dmnwb.view': 'map', 'dmnwb.file:A': 'a.dmn' }, remove: ['text'] });

      // two canvases with one file: each sends its own changes, and the entries of the other stay
      expect((await send(sent[2])).status).toBe(200);
      expect((await send({ set: { 'dmnwb.file:B': 'b.dmn' }, remove: [] })).status).toBe(200);
      expect(readView(file)).toEqual({ 'dmn-workbench.tiles': '0', 'dmnwb.view': 'map', 'dmnwb.file:A': 'a.dmn', 'dmnwb.file:B': 'b.dmn' });
      expect((await send({ set: 'no', remove: 'no' })).status).toBe(200);
      expect(Object.keys(readView(file))).toHaveLength(4);
      expect((await send({ set: { big: 'x'.repeat(MAX_VIEW_BYTES) } })).status).toBe(413);
      expect(Object.keys(readView(file))).toHaveLength(4);
    } finally { own.close(); rmSync(dir, { recursive: true, force: true }); }
    expect(parseView(null)).toEqual({});
    expect(parseView('not json')).toEqual({});
    expect(parseView('[1]')).toEqual({});
    expect(mergeView({ a: '1', b: '2' }, { b: '3', c: 4 }, ['a', 5])).toEqual({ b: '3' });
    expect(viewScript(null)).not.toContain('fetch');
    void writeView;
  });
  it('gives a busy file on Windows more tries before the view file is replaced', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wb-replace-'));
    try {
      const part = join(dir, 'view.json.part');
      const file = join(dir, 'view.json');
      const busy = (code: string) => Object.assign(new Error(code), { code });
      // busy two times, then the rename works
      writeFileSync(part, 'new');
      let calls = 0;
      replaceWith(part, file, (from, to) => { calls++; if (calls < 3) throw busy('EPERM'); renameSync(from, to); }, 10);
      expect(calls).toBe(3);
      expect(readFileSync(file, 'utf8')).toBe('new');
      // always busy: the error goes up after the last try, and the part file is gone
      writeFileSync(part, 'newer');
      calls = 0;
      expect(() => replaceWith(part, file, () => { calls++; throw busy('EBUSY'); }, 4)).toThrow('EBUSY');
      expect(calls).toBe(4);
      expect(existsSync(part)).toBe(false);
      expect(readFileSync(file, 'utf8')).toBe('new');
      // another error gets no second try
      writeFileSync(part, 'newer');
      calls = 0;
      expect(() => replaceWith(part, file, () => { calls++; throw busy('ENOSPC'); }, 10)).toThrow('ENOSPC');
      expect(calls).toBe(1);
      // the default: more tries only on Windows
      writeFileSync(part, 'newer');
      calls = 0;
      expect(() => replaceWith(part, file, () => { calls++; throw busy('EPERM'); })).toThrow('EPERM');
      expect(calls).toBe(process.platform === 'win32' ? 10 : 1);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it('has no dev routes when the host does not ask for them', async () => {
    expect((await get('dev/asks')).status).toBe(404);
  });
  it('opens only a wizard file that it built', async () => {
    const asked: string[] = [];
    const own = await startWorkbench({ root: workspace, uiDir: ui, compilerPlaces: [], openFile: file => { asked.push(file); } });
    open.push(own);
    writeFileSync(join(workspace, 'loan.wizard.html'), '<!doctype html><title>not built here</title>');
    const ask = (path: unknown) => fetch(own.url + 'api/wizard/open', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path }) });
    expect((await ask('loan.wizard.html')).status).toBe(409);
    expect((await ask('../other.wizard.html')).status).toBeGreaterThanOrEqual(400);
    expect((await ask('loan.dmn')).status).toBeGreaterThanOrEqual(400);
    expect((await ask(undefined)).status).toBeGreaterThanOrEqual(400);
    expect(asked).toEqual([]);
  });
  it('shows the preview only of a wizard file that it built', async () => {
    const asked: string[] = [];
    const own = await startWorkbench({ root: workspace, uiDir: ui, compilerPlaces: [], openUrl: address => { asked.push(address); } });
    open.push(own);
    writeFileSync(join(workspace, 'loan.wizard.html'), '<!doctype html><script type="application/json" id="wizard-data">{"mode":"form"}</script>');
    for (const path of ['loan.wizard.html', '../other.wizard.html', 'loan.dmn', '']) {
      for (const route of ['api/wizard/preview-info', 'api/wizard/preview-frame']) expect((await fetch(`${own.url}${route}?path=${encodeURIComponent(path)}`)).status, route + ' ' + path).toBeGreaterThanOrEqual(400);
      expect((await fetch(own.url + 'api/wizard/preview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path }) })).status, path).toBeGreaterThanOrEqual(400);
    }
    expect(asked).toEqual([]);
  });
  it('gives a request of the page to the assistant of the host', async () => {
    const r = await fetch(bench.url + 'api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: ' Explain this ', title: 'Explain' }) });
    expect(await r.json()).toMatchObject({ connected: true });
    await expect.poll(() => asked).toEqual([{ prompt: 'Explain this', title: 'Explain' }]);
  });
  it('has every action as a list that a host can run', async () => {
    expect(bench.actionList.map(a => a.name)).toEqual(ACTIONS.map(a => a.name));
    const models = bench.actionList.find(a => a.name === 'list_models')!;
    expect(await models.run()).toEqual({ workspace, models: [{ path: 'loan.dmn', hasTests: true, hasSidecar: false }] });
    // an action that the page answers: no page is open
    await expect(bench.actionList.find(a => a.name === 'run_tests')!.run()).rejects.toThrow('has not loaded');
    // open_file takes a model only
    await expect(bench.actions.open_file({ path: 'loan.tests.yaml' })).rejects.toThrow('Only .dmn files');
    await expect(bench.actions.open_file({ path: 'loan.dmn' })).rejects.toThrow('bring the DMN Workbench canvas to the front');
  });
  it('create_model checks the path before it asks the page, and a new file never replaces a file (issue 60)', async () => {
    const create = bench.actions.create_model;
    const before = readFileSync(join(workspace, 'loan.dmn'), 'utf8');
    await expect(create({})).rejects.toThrow('Give the path of the new model');
    await expect(create({ path: 'loan.dmn', name: 'Other' })).rejects.toThrow('The file "loan.dmn" exists already. Nothing was changed.');
    await expect(create({ path: 'loan' })).rejects.toThrow('exists already');
    await expect(create({ path: '../outside.dmn' })).rejects.toThrow('outside the workspace');
    await expect(create({ path: 'node_modules/x.dmn' })).rejects.toThrow('not part of the workspace files');
    await expect(create({ path: 'new.dmn', name: 5 })).rejects.toThrow('"name" must be a text');
    // a good path goes to the page (no page is open in this test)
    await expect(create({ path: 'examples/new-model' })).rejects.toThrow('bring the DMN Workbench canvas to the front');
    expect(readFileSync(join(workspace, 'loan.dmn'), 'utf8')).toBe(before);
    // the write of the page: "create" makes a file and its folder, and refuses a path that is taken
    const write = (body: unknown) => fetch(bench.url + 'api/file', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    expect((await write({ path: 'examples/new-model.dmn', content: '<definitions/>', create: true })).status).toBe(200);
    expect(readFileSync(join(workspace, 'examples', 'new-model.dmn'), 'utf8')).toBe('<definitions/>');
    const taken = await write({ path: 'examples/new-model.dmn', content: '<other/>', create: true });
    expect(taken.status).toBe(409);
    expect(await taken.json()).toMatchObject({ error: 'The file exists already. Nothing was changed.' });
    expect((await write({ path: 'loan.dmn', content: '<other/>', create: true })).status).toBe(409);
    expect(readFileSync(join(workspace, 'examples', 'new-model.dmn'), 'utf8')).toBe('<definitions/>');
    expect(readFileSync(join(workspace, 'loan.dmn'), 'utf8')).toBe(before);
    rmSync(join(workspace, 'examples'), { recursive: true });
  });
  it('an action that comes before the page waits for the page', async () => {
    const late = await startWorkbench({ root: workspace, uiDir: ui, compilerPlaces: [], pageWaitMs: 5000 });
    open.push(late);
    const summary = late.actions.get_model_summary();
    const tests = late.actions.run_tests();
    await new Promise(r => setTimeout(r, 150));
    // the page loads: it opens the event stream, sends its state, and answers the request
    const events = await fetch(late.url + 'api/events');
    const reader = events.body!.getReader();
    const post = (path: string, body: unknown) => fetch(late.url + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    await post('api/state', { file: 'loan.dmn', unsavedChanges: false, summary: { decisions: 2 } });
    expect(await summary).toMatchObject({ file: 'loan.dmn', decisions: 2 });
    let seen = '';
    const REQUEST = /event: request\ndata: (.*)\n/;
    while (!REQUEST.test(seen)) seen += new TextDecoder().decode((await reader.read()).value);
    const request = JSON.parse(REQUEST.exec(seen)![1]);
    expect(request.action).toBe('run_tests');
    await post('api/reply', { id: request.id, result: { passed: 3 } });
    expect(await tests).toEqual({ passed: 3 });
    await reader.cancel();
  });
  it('runs one action at a time: an action that comes with open_file waits for it', async () => {
    const bench2 = await startWorkbench({ root: workspace, uiDir: ui, compilerPlaces: [], pageWaitMs: 5000 });
    open.push(bench2);
    const events = await fetch(bench2.url + 'api/events');
    const reader = events.body!.getReader();
    const post = (path: string, body: unknown) => fetch(bench2.url + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    await post('api/state', { file: 'old.dmn', unsavedChanges: false, summary: { name: 'Old' } });
    let seen = '';
    const requests = () => [...seen.matchAll(/event: request\ndata: (.*)\n/g)].map(m => JSON.parse(m[1]) as { id: string; action: string });
    const read = async (count: number) => { while (requests().length < count) seen += new TextDecoder().decode((await reader.read()).value); return requests(); };

    // the assistant sends three actions at the same moment
    const opened = bench2.actions.open_file({ path: 'loan.dmn' });
    const analysis = bench2.actions.analyze_table({ element: 'D' });
    const summary = bench2.actions.get_model_summary();
    let summaryDone = false;
    void summary.then(() => { summaryDone = true; });

    const first = await read(1);
    expect(first.map(r => r.action)).toEqual(['open_file']);
    // while the page loads the file, the other actions are not sent and not answered
    await new Promise(r => setTimeout(r, 200));
    expect(requests().map(r => r.action)).toEqual(['open_file']);
    expect(summaryDone).toBe(false);

    // the page has loaded the file: it sends its new state, then it answers
    await post('api/state', { file: 'loan.dmn', unsavedChanges: false, summary: { name: 'Loan' } });
    await post('api/reply', { id: first[0].id, result: { name: 'Loan' } });
    expect(await opened).toEqual({ name: 'Loan' });
    const second = await read(2);
    expect(second.map(r => r.action)).toEqual(['open_file', 'analyze_table']);
    await post('api/reply', { id: second[1].id, result: { summary: 'No gaps or overlaps' } });
    expect(await analysis).toEqual({ summary: 'No gaps or overlaps' });
    expect(await summary).toMatchObject({ file: 'loan.dmn', name: 'Loan' });

    // an action that fails does not stop the ones after it
    await expect(bench2.actions.open_file({ path: 'nothing.dmn' })).rejects.toThrow();
    const after = bench2.actions.run_tests();
    const third = await read(3);
    expect(third[2].action).toBe('run_tests');
    await post('api/reply', { id: third[2].id, result: { passed: 1 } });
    expect(await after).toEqual({ passed: 1 });
    await reader.cancel();
  });
  it('without an assistant it keeps the requests (the dev server)', async () => {
    const dev = await startWorkbench({ root: workspace, uiDir: ui, compilerPlaces: [], dev: true });
    open.push(dev);
    const r = await fetch(dev.url + 'api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: 'Hello', title: 'T' }) });
    expect(await r.json()).toMatchObject({ connected: false });
    const asks = await (await fetch(dev.url + 'dev/asks')).json() as { asks: { prompt: string }[] };
    expect(asks.asks.map(a => a.prompt)).toEqual(['Hello']);
  });
});
