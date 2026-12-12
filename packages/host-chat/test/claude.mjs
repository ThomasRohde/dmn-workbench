/**
 * The extension for the Claude desktop app, as it is packed: a browser plus the stdio MCP server from the .mcpb file.
 * The parent page is a host of the MCP Apps standard only. It has none of the additions of ChatGPT (no file viewer,
 * no extended messages), as the Claude desktop app has none.
 */
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { checkLesson } from './lesson.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
let chromium;
try { ({ chromium } = await import('playwright')); }
catch { ({ chromium } = createRequire(join(execSync('npm root -g').toString().trim(), 'loader.cjs'))('playwright')); }
const dir = await mkdtemp(join(tmpdir(), 'dmn-claude-'));
const stem = 'loan-pre-approval', name = stem + '.dmn', path = join(dir, name);
let browser, client;
try {
  for (const suffix of ['.dmn', '.tests.yaml', '.wizard.yaml']) await copyFile(resolve(root, '../workbench/samples', stem + suffix), join(dir, stem + suffix));
  const { version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  // The .mcpb file is a zip file. The Claude desktop app extracts it and starts the command of the manifest.
  const extracted = join(dir, 'extension');
  await mkdir(extracted);
  const bundle = join(root, 'dist', 'dmn-workbench-claude-v' + version + '.mcpb');
  if (process.platform === 'win32') execFileSync('tar.exe', ['-xf', bundle, '-C', extracted]);
  else execFileSync('unzip', ['-q', bundle, '-d', extracted]);
  const manifest = JSON.parse(await readFile(join(extracted, 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, version);
  assert.equal(manifest.name, 'dmn-workbench');
  assert.equal(manifest.server.type, 'node');
  assert.equal(manifest.server.mcp_config.command, 'node');
  assert.ok((await stat(join(extracted, manifest.icon))).size > 0);
  assert.ok((await stat(join(extracted, manifest.server.entry_point))).isFile());
  // the manifest writes the path with '/'. normalize() gives the separators of the system, so that the check works on Windows too
  const args = manifest.server.mcp_config.args.map(arg => normalize(arg.replace('${__dirname}', extracted)));
  assert.deepEqual(args, [join(extracted, manifest.server.entry_point)]);

  client = new Client({ name: 'claude-ai', version: '1' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args, env: { DMN_WORKBENCH_SAMPLE_DIR: join(dir, 'practice'), DMN_WORKBENCH_TEST_NO_BROWSER: '1' } }));
  const { tools } = await client.listTools();
  const launcher = tools.find(t => t.name === 'open_loan_workbench');
  // the standard field: a host that does not know the fields of ChatGPT finds the page with it
  assert.equal(launcher._meta.ui.resourceUri, 'ui://dmn-workbench/editor.html');
  const skill = await client.callTool({ name: 'read_skill', arguments: { name: 'policy-to-dmn' } });
  assert.ok(!skill.isError && skill.content[0].text.includes('clause'));
  const resource = await client.readResource({ uri: launcher._meta.ui.resourceUri });
  assert.equal(resource.contents[0].mimeType, 'text/html;profile=mcp-app');
  const html = resource.contents[0].text;
  assert.doesNotMatch(html, /ChatGPT/, 'The page for Claude must not name another assistant.');

  browser = await chromium.launch({ ...(process.platform === 'win32' ? { channel: 'msedge' } : {}), headless: true });
  const page = await browser.newPage({ viewport: { width: 1500, height: 960 } });
  page.on('pageerror', err => console.error(err.message));
  let editorId, sent;
  const called = [];
  async function host(method, params) {
    if (method === 'ui/initialize') return {
      protocolVersion: params.protocolVersion, hostInfo: { name: 'Claude host fixture', version: '1' },
      hostCapabilities: { serverTools: {}, serverResources: {}, message: {}, updateModelContext: {} },
      hostContext: { displayMode: 'inline', availableDisplayModes: ['inline', 'fullscreen'], theme: 'light', platform: 'desktop' },
    };
    if (method === 'tools/call') { called.push(params.name); return client.callTool(params); }
    if (method === 'ui/update-model-context') {
      editorId = params.content[0].text.match(/editorId ([\w-]+)/)[1];
      return {};
    }
    if (method === 'ui/message') { sent = params; return {}; }
    throw new Error('Unsupported host method ' + method);
  }
  await page.exposeFunction('hostRequest', host);
  await page.route('https://workbench.test/', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Host</title>' }));
  await page.goto('https://workbench.test/');
  // Claude calls the tool with no arguments: the page shows the model chooser.
  const opened = await client.callTool({ name: 'open_loan_workbench', arguments: {} });
  assert.ok(!opened.isError, opened.content[0]?.text);
  await page.evaluate(({ html }) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    frame.style.cssText = 'width:720px;height:150px;border:0';
    window.onmessage = async e => {
      if (e.source !== frame.contentWindow || !e.data?.method) return;
      const { method, params, id } = e.data;
      const send = msg => frame.contentWindow?.postMessage({ jsonrpc: '2.0', ...msg }, '*');
      if (method === 'ui/notifications/initialized') send({ method: 'ui/notifications/tool-input', params: { arguments: {} } });
      else if (method === 'ui/notifications/size-changed') { if (params.height) frame.style.height = params.height + 'px'; }
      else if (method === 'ui/request-display-mode') {
        frame.style.cssText = 'width:100%;height:93vh;border:0';
        send({ id, result: { mode: params.mode } });
        send({ method: 'ui/notifications/host-context-changed', params: { displayMode: params.mode } });
      } else if (id !== undefined) {
        try { send({ id, result: await window.hostRequest(method, params) }); }
        catch (error) { send({ id, error: { code: -32000, message: error.message } }); }
      }
    };
    frame.srcdoc = html;
    document.body.append(frame);
  }, { html });
  const frame = page.frames().find(f => f.parentFrame());
  // The page asks for full screen itself: the user does not get a small card first.
  await frame.waitForFunction(() => window.innerWidth > 1000 && window.innerHeight > 800);
  const chooser = frame.getByRole('dialog', { name: 'DMN Workbench' });
  await chooser.waitFor();
  await chooser.getByRole('button', { name: 'Open model', exact: true }).click();
  await frame.getByLabel('Folder or .dmn file').fill(dir);
  await frame.getByRole('button', { name: 'Open', exact: true }).click();
  await frame.getByRole('button', { name: name + ' DMN', exact: true }).click();
  await frame.waitForFunction(() => window.__workbench?.getState().model || window.__workbench?.getState().loadError);
  assert.equal(await frame.evaluate(() => window.__workbench.getState().loadError), null);
  assert.equal(await frame.locator('#host-expand').isHidden(), true);
  assert.equal(await frame.locator('#host-source').textContent(), 'Save writes to ' + path);
  // The page names Claude, with the neutral chat icon.
  await frame.getByRole('button', { name: 'Ask Claude', exact: true }).first().locator('[data-assistant-icon="Claude"] path').waitFor();
  assert.equal(await frame.getByRole('button', { name: /ChatGPT|Copilot/ }).count(), 0);
  assert.equal(await frame.locator('[data-mark="openai-blossom"]').count(), 0);
  await checkLesson(frame);

  const action = async (tool, input = {}) => {
    const reply = await client.callTool({ name: tool, arguments: { editorId, ...input } });
    assert.ok(!reply.isError, reply.content[0].text);
    return JSON.parse(reply.content[0].text);
  };
  await frame.waitForFunction(() => true);
  const summary = await action('get_model_summary');
  assert.deepEqual({ total: summary.tests.total, passed: summary.tests.passed }, { total: 8, passed: 7 });
  // Ask: a message of the standard goes to the chat, with no field of another host.
  await frame.getByRole('button', { name: 'Ask Claude', exact: true }).first().click();
  await frame.locator('[data-preset="free"]').click();
  await frame.locator('#ask-text').fill('Propose the note "Manual underwriting review" on rule 1 of Credit risk category.');
  await frame.getByRole('button', { name: 'Send to Claude' }).click();
  await frame.waitForFunction(() => window.__workbench.getState().asks.length === 1);
  assert.equal(sent.role, 'user');
  await frame.getByText('Press Enter there to send it.').waitFor();
  assert.equal(sent._meta, undefined);
  assert.ok(sent.content[0].text.includes(editorId));
  assert.match(sent.content[0].text, /Manual underwriting review/);
  // A proposal of the assistant: the user accepts it in the page, and only the user saves.
  const original = await readFile(path, 'utf8');
  await action('propose_change', { title: 'Document underwriting review', operations: [{ op: 'set_cell', decision: 'Credit risk category', rule: 1, column: 1, part: 'annotation', text: 'Manual underwriting review' }] });
  const review = frame.locator('section.proposal');
  if (process.env.SHOTS) {
    // The picture for the web page: the font Inter of the site, so that no font of this computer shows.
    const font = await readFile(resolve(root, '../../site/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'));
    await frame.addStyleTag({ content: `@font-face { font-family: "Inter Shot"; src: url(data:font/woff2;base64,${font.toString('base64')}); font-weight: 100 900; } :root { --font-sans: "Inter Shot", sans-serif !important; }` });
    await frame.evaluate(() => document.fonts.ready);
    await review.locator('.proposal-facts button').click();
    await frame.locator('#app').screenshot({ path: join(process.env.SHOTS, 'claude-loan.png') });
  }
  await review.getByRole('button', { name: 'Accept', exact: true }).click();
  assert.equal((await action('get_proposal_status')).decided.at(-1).status, 'accepted');
  assert.equal(await readFile(path, 'utf8'), original);
  await frame.locator('#app').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('Control+s');
  await frame.waitForFunction(() => !window.__workbench.getState().dirty && !window.__workbench.getState().saving).catch(() => {});
  await assert.doesNotReject(async () => {
    for (let i = 0; i < 50; i++) {
      if ((await readFile(path, 'utf8')).includes('Manual underwriting review')) return;
      await new Promise(done => setTimeout(done, 100));
    }
    throw new Error('Save did not write the accepted note to the file.');
  });
  assert.ok(called.includes('folder_write') || called.includes('save_local_model'));
  // The live wizard: a frame in the page, from the one HTML file.
  await frame.locator('[data-layout-menu]').click();
  await frame.locator('[data-tile-view="wizard"]').click();
  if (await frame.locator('.layout-list').isVisible()) await page.keyboard.press('Escape');
  await frame.frameLocator('.wv-frame').locator('.wz').first().waitFor();
  // The Help says how Ask works in Claude (the user sends the request), and that the workspace is the folder of the model.
  await frame.locator('[data-layout-menu]').click();
  await frame.locator('[data-tile-view="help"]').click();
  if (await frame.locator('.layout-list').isVisible()) await page.keyboard.press('Escape');
  await frame.locator('#help-copilot [data-ask-host="claude"]').waitFor();
  assert.match(await frame.locator('[data-ask-host="claude"]').textContent(), /chat input of Claude.*press Enter/);
  assert.match(await frame.locator('#help-files').textContent(), /the workspace is the folder of the open model/);
  assert.match(await frame.locator('#help-quick-start').textContent(), /first open a model, or the practice copy/);
  assert.equal(await frame.locator('#help-copilot').textContent().then(t => /Not connected to Claude/.test(t)), false);
  console.log('Claude extension passed: manifest, model chooser, full screen, Ask, proposal, accept, save, the live wizard and the Help for Claude, with a host of the MCP Apps standard only.');
} finally {
  await browser?.close();
  await client?.close();
  await rm(dir, { recursive: true, force: true });
}
