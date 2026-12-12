/** A browser plus the packaged stdio MCP server. The parent iframe host implements ChatGPT's file and active-chat methods. */
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { connectLive } from './live-client.mjs';
import { checkLesson } from './lesson.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
let chromium;
try { ({ chromium } = await import('playwright')); }
catch { ({ chromium } = createRequire(join(execSync('npm root -g').toString().trim(), 'loader.cjs'))('playwright')); }
const dir = await mkdtemp(join(tmpdir(), 'dmn-chatgpt-'));
const stem = 'loan-pre-approval', name = stem + '.dmn', path = join(dir, name);
const sampleDir = join(dir, 'practice');
const file = { name, resourceUri: 'host-resource://loan' };
const live = process.argv.includes('--live');
const release = process.argv.includes('--release');
let browser, client;
try {
  for (const suffix of ['.dmn', '.tests.yaml', '.wizard.yaml']) {
    await copyFile(resolve(root, '../workbench/samples', stem + suffix), join(dir, stem + suffix));
  }
  // A logo next to the model: the live wizard of the Wizard view shows it from a data address.
  await writeFile(join(dir, 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#002B45"/></svg>');
  const sidecarPath = join(dir, stem + '.wizard.yaml');
  await writeFile(sidecarPath, (await readFile(sidecarPath, 'utf8')) + '\nlook:\n  logo: {file: logo.svg, alt: Practice bank}\n');
  const companionPath = join(dir, stem + '.tests.yaml');
  const companion = (await readFile(companionPath, 'utf8')).replace(/^model:[^\n]*\n/m, '');
  await writeFile(companionPath, companion);
  let server = join(root, 'dist/server.mjs');
  // --plugin <folder>: the server of an installed plugin, for example the one that Codex put in its cache.
  const pluginAt = process.argv.indexOf('--plugin');
  const pluginArg = pluginAt > 0 ? process.argv[pluginAt + 1] : undefined;
  if (pluginAt > 0 && (!pluginArg || pluginArg.startsWith('--'))) throw new Error('--plugin needs the folder of the installed plugin.');
  const installed = pluginArg ? resolve(pluginArg) : undefined;
  if (installed) {
    const legacy = JSON.parse(await readFile(join(installed, '.codex-plugin/plugin.json'), 'utf8'));
    const config = JSON.parse(await readFile(join(installed, legacy.mcpServers), 'utf8'));
    server = resolve(installed, config.mcpServers['dmn-workbench'].args[0]);
  } else if (release) {
    const { version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
    const archive = join(root, 'dist', 'dmn-workbench-chatgpt-v' + version + '.zip');
    const extracted = join(dir, 'release');
    await mkdir(extracted);
    if (process.platform === 'win32') execFileSync('tar.exe', ['-xf', archive, '-C', extracted]);
    else execFileSync('unzip', ['-q', archive, '-d', extracted]);
    const catalog = JSON.parse(await readFile(join(extracted, '.agents/plugins/marketplace.json'), 'utf8'));
    assert.equal(catalog.name, 'dmn-workbench');
    const plugin = resolve(extracted, catalog.plugins[0].source.path);
    const manifest = JSON.parse(await readFile(join(plugin, 'plugin.json'), 'utf8'));
    assert.equal(manifest.version, version);
    const legacy = JSON.parse(await readFile(join(plugin, '.codex-plugin/plugin.json'), 'utf8'));
    assert.equal(legacy.version, version);
    const config = JSON.parse(await readFile(join(plugin, legacy.mcpServers), 'utf8'));
    server = resolve(plugin, config.mcpServers['dmn-workbench'].args[0]);
  }
  client = live ? await connectLive(dir, release || installed ? server : undefined) : new Client({ name: 'chatgpt-host-check', version: '1' });
  if (!live) {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [server], env: { DMN_WORKBENCH_SAMPLE_DIR: sampleDir, DMN_WORKBENCH_TEST_NO_BROWSER: '1' } }));
  }
  const { tools } = await client.listTools();
  const skill = await client.callTool({ name: 'read_skill', arguments: { name: 'policy-to-dmn' } });
  assert.ok(!skill.isError && skill.content[0].text.includes('clause'));
  const opener = tools.find(t => t.name === 'open_dmn');
  const launcher = tools.find(t => t.name === 'open_loan_workbench');
  assert.ok(launcher._meta['openai/ui'].entrypoints.some(e => e.type === 'global'));
  assert.equal(launcher._meta.ui.resourceUri, 'ui://dmn-workbench/editor.html');
  const workbenchIcon = await readFile(resolve(root, '../../plugin/extensions/dmn-workbench/icon.png'));
  const expectedIcons = [{ src: 'data:image/png;base64,' + workbenchIcon.toString('base64'), mimeType: 'image/png', sizes: ['64x64'] }];
  assert.deepEqual(launcher.icons, expectedIcons);
  assert.deepEqual(opener.icons, expectedIcons);
  assert.deepEqual(opener._meta['openai/ui'].entrypoints, [{ type: 'file', extensions: ['.dmn'] }]);
  assert.deepEqual(tools.find(t => t.name === 'attach_editor')._meta.ui.visibility, ['app']);
  const resource = await client.readResource({ uri: opener._meta.ui.resourceUri });
  assert.equal(resource.contents[0].mimeType, 'text/html;profile=mcp-app');
  const html = resource.contents[0].text;
  browser = await chromium.launch({ ...(process.platform === 'win32' ? { channel: 'msedge' } : {}), headless: true });
  const page = await browser.newPage({ viewport: { width: 1500, height: 960 } });
  page.on('pageerror', err => console.error(err.message));
  let editorId, sent, turn, sidebar = false, context = '';
  const tag = text => createHash('sha256').update(text).digest('hex');
  async function host(method, params) {
    if (method === 'ui/initialize') return {
      protocolVersion: params.protocolVersion, hostInfo: { name: 'ChatGPT host fixture', version: '1' },
      hostCapabilities: { serverTools: {}, serverResources: {}, message: {}, updateModelContext: {}, experimental: { 'openai/resource': {}, 'openai/message': {} } },
      hostContext: { displayMode: sidebar ? 'fullscreen' : 'inline', availableDisplayModes: sidebar ? ['fullscreen'] : ['inline', 'fullscreen'], theme: 'light', platform: 'desktop' },
    };
    if (method === 'resources/read') {
      assert.equal(params.uri, file.resourceUri);
      const text = await readFile(path, 'utf8');
      return { contents: [{ uri: params.uri, text, _meta: { 'openai/resource': { writable: true, etag: tag(text) } } }] };
    }
    if (method === 'openai/resources/write') {
      assert.equal(params.uri, file.resourceUri);
      const actual = tag(await readFile(path, 'utf8'));
      if (params.ifMatch !== actual) return { outcome: 'conflict', etag: actual };
      await writeFile(path, params.text);
      return { outcome: 'saved', etag: tag(params.text) };
    }
    if (method === 'tools/call') return client.callTool({ ...params, _meta: { 'openai/resource': { path } } });
    if (method === 'ui/update-model-context') {
      editorId = params.content[0].text.match(/editorId ([\w-]+)/)[1];
      context = params.content.map(c => c.text).join('\n');
      return {};
    }
    if (method === 'ui/message') {
      sent = params;
      if (live) turn = await client.sendMessage(params.content[0].text);
      return {};
    }
    throw new Error('Unsupported host method ' + method);
  }
  await page.exposeFunction('hostRequest', host);
  // A secure browser origin for crypto.randomUUID and normal iframe storage.
  await page.route('https://workbench.test/', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Host</title>' }));
  await page.goto('https://workbench.test/');
  async function open(entry = 'file') {
    sidebar = entry.startsWith('sidebar');
    let pageHtml = html;
    if (sidebar) {
      // URI retained by the desktop sidebar from a previous installation.
      const savedUri = 'ui://dmn-workbench/editor-cd829ef934f8.html';
      const cached = await client.readResource({ uri: savedUri });
      assert.equal(cached.contents[0].uri, savedUri);
      assert.equal(cached.contents[0].text, html);
      pageHtml = cached.contents[0].text;
    }
    const args = entry === 'file' ? { file } : entry === 'example' ? { example: 'loan' } : {};
    const opened = await client.callTool({ name: entry === 'file' ? 'open_dmn' : 'open_loan_workbench', arguments: args });
    assert.ok(!opened.isError, opened.content[0]?.text);
    await page.evaluate(({ html, args, sidebar }) => {
      document.querySelector('iframe')?.remove();
      const frame = document.createElement('iframe');
      // As a chat host shows the page: scripts only. A form submit is blocked in such a frame.
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      frame.style.cssText = sidebar ? 'width:100%;height:93vh;border:0' : 'width:720px;height:150px;border:0';
      window.onmessage = async e => {
        if (e.source !== frame.contentWindow || !e.data?.method) return;
        const { method, params, id } = e.data;
        const send = msg => frame.contentWindow?.postMessage({ jsonrpc: '2.0', ...msg }, '*');
        if (method === 'ui/notifications/initialized') {
          send({ method: 'ui/notifications/tool-input', params: { arguments: args } });
        } else if (method === 'ui/notifications/size-changed') {
          if (params.height) frame.style.height = params.height + 'px';
        } else if (method === 'ui/request-display-mode') {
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
    }, { html: pageHtml, args, sidebar });
    const frame = page.frames().find(f => f.parentFrame());
    if (sidebar) {
      const chooser = frame.getByRole('dialog', { name: 'DMN Workbench' });
      await chooser.waitFor();
      if (entry === 'sidebar-file') {
        await chooser.getByRole('button', { name: 'Open model', exact: true }).click();
        await frame.getByLabel('Folder or .dmn file').fill(dir);
        await frame.getByRole('button', { name: 'Open', exact: true }).click();
        await frame.getByRole('button', { name: name + ' DMN', exact: true }).waitFor();
        // the Enter key does the same as the button
        await frame.getByRole('button', { name: 'Parent folder', exact: true }).click();
        await frame.getByLabel('Folder or .dmn file').fill(dir);
        await frame.getByLabel('Folder or .dmn file').press('Enter');
        await frame.getByRole('button', { name: name + ' DMN', exact: true }).click();
      } else if (entry === 'sidebar-recent') {
        await chooser.getByRole('list', { name: 'Recent models' }).getByRole('button', { name: path, exact: true }).click();
      } else await chooser.getByRole('button', { name: 'Loan pre-approval' }).click();
    }
    await frame.waitForFunction(() => window.__workbench?.getState().model || window.__workbench?.getState().loadError);
    assert.equal(await frame.evaluate(() => window.__workbench.getState().loadError), null);
    await frame.waitForFunction(() => window.innerHeight >= 560);
    if (sidebar) assert.equal(await frame.locator('#host-expand').isHidden(), true);
    else await frame.getByRole('button', { name: 'Open fullscreen' }).click();
    await frame.waitForFunction(() => window.innerWidth > 1000 && window.innerHeight > 800);
    return frame;
  }
  const action = async (name, args = {}) => {
    const reply = await client.callTool({ name, arguments: { editorId, ...args } });
    assert.ok(!reply.isError, reply.content[0].text);
    return JSON.parse(reply.content[0].text);
  };
  let frame = await open(live && !release ? 'file' : 'sidebar-file');
  assert.equal(await frame.locator('#host-source').textContent(), 'Save writes to ' + path);
  const mark = '[data-assistant-icon="ChatGPT"]';
  await frame.getByRole('button', { name: 'Ask ChatGPT', exact: true }).first().locator(mark + ' path').waitFor();
  assert.equal(await frame.locator(mark + ' image').count(), 0);
  assert.equal(await frame.locator('.ask-btn ' + mark).first().getAttribute('data-mark'), 'openai-blossom');
  await frame.locator('.rail-head .cp-btn ' + mark + ' path').waitFor();
  await checkLesson(frame);
  await frame.getByRole('button', { name: 'Go to', exact: true }).click();
  await frame.locator('.goto-input').fill('ChatGPT');
  await frame.locator('.goto-list ' + mark + ' path').first().waitFor();
  await page.keyboard.press('Escape');
  const original = await readFile(path, 'utf8');
  const summary = await action('get_model_summary');
  assert.ok(summary.name && summary.elements && !summary.summary);
  assert.ok((await action('get_selection')).view);
  if (!live) {
    const prompts = await client.listPrompts();
    assert.ok(prompts.prompts.some(p => p.name === 'explain_decision'));
    assert.ok(!prompts.prompts.some(p => p.name === 'add_limit_tests'));
    const imported = await action('list_imports');
    assert.equal(imported.file, name);
    const uri = 'dmn-workbench://open/' + editorId + '/model.dmn';
    assert.match((await client.readResource({ uri })).contents[0].text, /definitions/);
  }
  const { total, passed, failed } = summary.tests;
  const baseline = { total, passed, failed };
  assert.deepEqual(baseline, { total: 8, passed: 7, failed: 1 });
  if (!live) {
    // Tests and the wizard sidecar are files of the folder of the model: the user can change them here.
    assert.ok(await frame.locator('.rail').getByRole('button', { name: /^(Add case|Case)$/ }).count() > 0);
    assert.ok(await frame.getByRole('button', { name: /^Edit case / }).count() > 0);
    const toggleWizard = async () => {
      await frame.locator('[data-layout-menu]').click();
      await frame.locator('[data-tile-view="wizard"]').click();
      if (await frame.locator('.layout-list').isVisible()) await page.keyboard.press('Escape');
    };
    await toggleWizard();
    const yaml = frame.locator('[aria-label="Wizard sidecar, YAML"]');
    await yaml.waitFor();
    // The live wizard runs in a frame inside the page, from the one HTML file.
    const wizard = frame.frameLocator('.wv-frame');
    await wizard.locator('.wz').first().waitFor();
    assert.equal(await frame.locator('.wv-preview .expect-fail').count(), 0);
    // The server reads the picture files of the sidecar: the preview shows the logo, not its file name.
    const logo = wizard.locator('.wz-logo img.wz-logo-img').first();
    await logo.waitFor();
    assert.match(await logo.getAttribute('src'), /^data:image\/svg\+xml;base64,/);
    assert.equal(await logo.getAttribute('alt'), 'Practice bank');
    await wizard.locator('[data-action="start"], [data-action="next"]').first().click();
    await wizard.locator('.wz-step, .wz-card').first().waitFor();
    assert.equal(await yaml.getAttribute('contenteditable'), 'true');
    // "Build HTML file": the server writes <name>.wizard.html next to the saved model.
    await frame.locator('button[data-build]').click();
    await frame.locator('[data-build="ok"]').waitFor();
    assert.equal(await frame.locator('[data-preview-built]').count(), 1);
    const builtPath = (await frame.locator('.wv-build-path').textContent()).trim();
    assert.match(builtPath, /\.wizard\.html$/);
    const builtHtml = await readFile(builtPath, 'utf8');
    assert.match(builtHtml, /id="wizard-data"/);
    assert.match(builtHtml, /Loan pre-approval/i);
    // The preview in a stand-in host page: a small server on this computer gives it to the browser of the user.
    const shown = await action('preview_wizard');
    assert.match(shown.url, /^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{32}\/0\/preview\.html\?path=loan-pre-approval\.wizard\.html$/);
    const at = rest => fetch(new URL(rest, shown.url));
    assert.match(await (await at(shown.url)).text(), /preview\.js/);
    assert.equal((await at('preview.js')).status, 200);
    const facts = await (await at('api/wizard/preview-info?path=loan-pre-approval.wizard.html')).json();
    assert.equal(facts.path, 'loan-pre-approval.wizard.html');
    const copy = await at('api/wizard/preview-frame?path=loan-pre-approval.wizard.html');
    assert.match(copy.headers.get('content-security-policy'), /^sandbox /);
    assert.match(await copy.text(), /id="wizard-data"/);
    assert.equal((await at('api/wizard/preview-frame?path=other.wizard.html')).status, 404);
    assert.equal((await at('../1/preview.html')).status, 404);
    assert.equal((await fetch(shown.url.replace(/\/[0-9a-f]{32}\//, '/' + '0'.repeat(32) + '/'))).status, 404);
    {
      // The assistant shows a key of the sidecar: the Wizard view picks its part in the preview. The pick goes to the
      // context of the chat, and get_selection has it with its lines.
      const select = await action('select', { sidecarPath: 'steps[0].title' });
      assert.equal(select.shownInPreview, true, JSON.stringify(select));
      await frame.locator('[data-pick-bar]').waitFor();
      for (let i = 0; i < 50 && !/Picked in the preview/.test(context); i++) await page.waitForTimeout(100);
      assert.match(context, /The user works in the Wizard view of DMN Workbench, on step 1 of \d+, “The loan”\.\nPicked in the preview:\n- “The loan”: steps\[0\]\.title, line \d+ of /);
      const picked = (await action('get_selection')).wizard.picked[0];
      assert.equal(picked.path, 'steps[0].title');
      assert.match(picked.text, /title: The loan/);
      await frame.locator('[data-pick-clear]').click();
      for (let i = 0; i < 50 && /Wizard view/.test(context); i++) await page.waitForTimeout(100);
      assert.doesNotMatch(context, /Wizard view/);
    }
    await toggleWizard();
    // Export: the server writes the file next to the model.
    await frame.locator('[data-export-open]').click();
    await frame.locator('[data-export="save-svg"]').click();
    await frame.locator('[data-export-saved]').getByText('.diagram.svg', { exact: false }).first().waitFor();
    assert.match(await readFile(join(dir, stem + '.diagram.svg'), 'utf8'), /^<svg/);
    await page.keyboard.press('Escape');
    await frame.locator('.export-dialog').waitFor({ state: 'detached' });
  }
  await frame.locator('[data-node="d_risk"] .shape').click();
  const cell = frame.locator('.cell[data-r="0"][data-c="0"]').first();
  await cell.click();
  await page.keyboard.press('Enter');
  await frame.locator('.cell.editing .cm-content').waitFor();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('>= 721');
  await page.keyboard.press('Enter');
  const rule = { element: 'Credit risk category', rule: 1 };
  assert.match(JSON.stringify(await action('get_rule', rule)), />= 721/);
  assert.equal((await action('get_model_summary')).unsavedChanges, true);
  await cell.click();
  await page.keyboard.press('Shift+F10');
  await frame.locator('.cp-menu [data-action="explain-rule"]').click();
  await frame.waitForFunction(() => ['chat', 'answered'].includes(window.__workbench.getState().asks.at(-1)?.status));
  assert.deepEqual(sent._meta['openai/message'], { target: 'active', send: true });
  assert.ok(sent.content[0].text.includes(editorId) && sent.content[0].text.includes('>= 721'));
  assert.doesNotMatch(sent.content[0].text, /invoke_canvas_action/);
  const requestId = sent.content[0].text.match(/requestId ([\w-]+)/)[1];
  if (live) await client.waitTurn(turn);
  else await action('answer_workbench', { requestId, text: 'The current unsaved threshold is 721.' });
  assert.equal(await frame.evaluate(() => window.__workbench.getState().asks.at(-1).status), 'answered');
  assert.match(await frame.locator('.answer').innerText(), /721/);
  await frame.locator('.answer button[aria-label^="Close"]').first().click();
  await frame.getByRole('button', { name: 'Ask ChatGPT', exact: true }).first().click();
  await frame.locator('[data-preset="free"]').click();
  await frame.locator('#ask-text').fill('Keep my threshold. Propose setting the annotation of rule 1 of Credit risk category to exactly "Manual underwriting review".');
  await frame.getByRole('button', { name: 'Send to ChatGPT' }).click();
  await frame.waitForFunction(() => window.__workbench.getState().asks.length === 2);
  assert.match(sent.content[0].text, /Manual underwriting review/);
  const proposal = { title: 'Document underwriting review', operations: [{ op: 'set_cell', decision: rule.element, rule: 1, column: 1, part: 'annotation', text: 'Manual underwriting review' }] };
  if (live) await client.waitTurn(turn);
  else await action('propose_change', proposal);
  const review = frame.locator('section.proposal');
  await review.locator('.proposal-facts button').click();
  assert.match(await review.locator('.proposal-list').innerText(), /Credit risk category: rule 1/);
  assert.match(await frame.locator('.focus.proposed').innerText(), /Manual underwriting review/);
  assert.match(await review.innerText(), /Tests with this change/);
  if (process.env.SHOTS) await frame.locator('#app').screenshot({ path: join(process.env.SHOTS, 'chatgpt-loan.png') });
  assert.equal(await readFile(path, 'utf8'), original);
  await review.getByRole('button', { name: 'Accept', exact: true }).click();
  assert.equal((await action('get_proposal_status')).decided.at(-1).status, 'accepted');
  assert.equal(await readFile(path, 'utf8'), original);
  // A proposal can change the test cases too. The file changes only when the user saves.
  assert.ok(tools.some(t => t.name === 'propose_test_cases'));
  if (!live) {
    await action('propose_change', { title: 'A case from the chat', operations: [{ op: 'add_test_case', name: 'Case from the chat', inputs: {}, expect: {} }] });
    await review.getByRole('button', { name: 'Accept', exact: true }).click();
    assert.equal((await action('get_proposal_status')).decided.at(-1).status, 'accepted');
    assert.equal(await readFile(companionPath, 'utf8'), companion);
  }
  const acceptedTests = await action('run_tests');
  await frame.getByRole('button', { name: 'Save', exact: true }).first().click();
  await frame.waitForFunction(() => { const s = window.__workbench.getState(); return s.rev === s.savedRev || s.toast?.kind === 'error'; });
  const xml = await readFile(path, 'utf8');
  if (!live) assert.match(await readFile(companionPath, 'utf8'), /Case from the chat/);
  assert.match(xml, /&gt;= 721/);
  assert.match(xml, /Manual underwriting review/);
  frame = await open(live && !release ? 'file' : 'sidebar-recent');
  assert.equal((await action('get_model_summary')).unsavedChanges, false);
  assert.match(JSON.stringify(await action('get_rule', rule)), /Manual underwriting review/);
  assert.deepEqual(await action('run_tests'), acceptedTests);
  // A proposal can also be declined. An intervening disk edit must survive a later Save.
  await action('propose_change', { ...proposal, operations: [{ ...proposal.operations[0], text: 'Declined change' }] });
  await frame.getByRole('button', { name: 'Reject', exact: true }).click();
  assert.equal((await action('get_proposal_status')).decided.at(-1).status, 'rejected');
  await frame.locator('[data-node="d_risk"] .shape').click();
  await frame.locator('.cell[data-r="0"][data-c="0"]').first().click();
  await page.keyboard.press('Enter');
  await frame.locator('.cell.editing .cm-content').waitFor();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('>= 722');
  await page.keyboard.press('Enter');
  const external = xml + '\n<!-- concurrent save -->\n';
  await writeFile(path, external);
  await frame.getByRole('button', { name: 'Save', exact: true }).first().click();
  await frame.waitForFunction(() => window.__workbench.getState().toast?.text.includes('changed on disk'));
  assert.equal(await readFile(path, 'utf8'), external);
  assert.equal((await action('get_model_summary')).unsavedChanges, true);
  // The Help says how Ask works in ChatGPT, and that the workspace is the folder of the model.
  await frame.locator('[data-layout-menu]').click();
  await frame.locator('[data-tile-view="help"]').click();
  if (await frame.locator('.layout-list').isVisible()) await page.keyboard.press('Escape');
  await frame.locator('#help-copilot [data-ask-host="chat"]').waitFor();
  assert.match(await frame.locator('[data-ask-host="chat"]').textContent(), /goes to the chat that opened the workbench/);
  assert.match(await frame.locator('#help-files').textContent(), /the workspace is the folder of the open model/);
  console.log('Loan round trip passed: ' + baseline.total + ' baseline cases, unsaved threshold, contextual Ask, proposed note, review, accept, save, reopen and the Help for ChatGPT.');
  if (!live) {
    // Choosing another model leaves an unsaved draft intact when the user cancels the switch.
    await frame.getByRole('button', { name: 'Models', exact: true }).click();
    await frame.getByRole('button', { name: 'Loan pre-approval' }).click();
    await frame.getByRole('button', { name: 'Stay here' }).click();
    assert.equal((await action('get_model_summary')).unsavedChanges, true);
    const previousEditor = editorId;
    await frame.getByRole('button', { name: 'Models', exact: true }).click();
    await frame.getByRole('button', { name: 'Loan pre-approval' }).click();
    await frame.getByRole('button', { name: 'Go on without saving' }).click();
    await frame.waitForFunction(() => document.getElementById('host-source').textContent.includes('Save writes the loan practice copy') && !document.getElementById('app').inert);
    assert.notEqual(editorId, previousEditor);
    const closed = await client.callTool({ name: 'get_model_summary', arguments: { editorId: previousEditor } });
    assert.ok(closed.isError);
    assert.equal((await action('get_model_summary')).unsavedChanges, false);
    assert.equal(await frame.locator('#host-source').textContent(), 'Save writes the loan practice copy to ' + join(sampleDir, name));
    await action('propose_change', proposal);
    await frame.getByRole('button', { name: 'Accept', exact: true }).click();
    await frame.getByRole('button', { name: 'Save', exact: true }).first().click();
    await frame.waitForFunction(() => { const s = window.__workbench.getState(); return s.savedRev === s.rev; });
    await open('sidebar-loan');
    assert.equal((await action('get_rule', rule)).note, 'Manual underwriting review');
    await open('example');
    assert.equal((await action('get_rule', rule)).note, 'Manual underwriting review');
    assert.equal(await readFile(path, 'utf8'), external);
    const renamedTests = 'model: previous-filename.dmn\n' + companion;
    await writeFile(companionPath, renamedTests);
    frame = await open('file');
    assert.equal((await action('get_rule', rule)).note, 'Manual underwriting review');
    await action('propose_change', { ...proposal, operations: [{ ...proposal.operations[0], text: 'Renamed project' }] });
    await frame.getByRole('button', { name: 'Accept', exact: true }).click();
    await frame.getByRole('button', { name: 'Save', exact: true }).first().click();
    await frame.waitForFunction(() => { const s = window.__workbench.getState(); return s.savedRev === s.rev; });
    assert.match(await readFile(path, 'utf8'), /Renamed project/);
    // Save writes the tests file with the name of the model that it is for now.
    assert.match(await readFile(companionPath, 'utf8'), /^model: loan-pre-approval\.dmn$/m);
    console.log('The fullscreen sidebar reopened the saved practice copy through its previous resource URI.');
    // The folder of the model is the workspace: the assistant lists, makes and opens models there, and builds the wizard.
    const listed = await action('list_models');
    assert.equal(listed.open, name);
    assert.ok(listed.models.some(m => m.path === name && m.hasTests && m.hasSidecar));
    const refusedPath = await client.callTool({ name: 'create_model', arguments: { editorId, path: '../outside.dmn' } });
    assert.ok(refusedPath.isError);
    const made = await action('create_model', { path: 'second', name: 'Second model' });
    assert.equal(made.created, 'second.dmn');
    assert.equal(made.opened, true, JSON.stringify(made));
    const second = join(dir, 'second.dmn');
    assert.match(await readFile(second, 'utf8'), /Second model/);
    await frame.waitForFunction(text => document.getElementById('host-source').textContent === text, 'Save writes to ' + second);
    assert.equal((await action('list_models')).open, 'second.dmn');
    const taken = await client.callTool({ name: 'create_model', arguments: { editorId, path: 'second.dmn' } });
    assert.ok(taken.isError);
    assert.match(taken.content[0].text, /exists already/);
    // Save is for the model that is open now, and the first model does not change.
    const first = await readFile(path, 'utf8');
    await action('propose_change', { title: 'A first input', operations: [{ op: 'add_input', name: 'Customer age', typeRef: 'number' },
      { op: 'add_element', kind: 'decision', name: 'Is adult', typeRef: 'boolean', requires: ['Customer age'], expression: 'Customer age >= 18' }] });
    await frame.getByRole('button', { name: 'Accept', exact: true }).click();
    await frame.getByRole('button', { name: 'Save', exact: true }).first().click();
    await frame.waitForFunction(() => { const s = window.__workbench.getState(); return s.savedRev === s.rev || s.toast?.kind === 'error'; });
    assert.match(await readFile(second, 'utf8'), /Customer age/);
    assert.equal(await readFile(path, 'utf8'), first);
    const build = await action('build_wizard');
    assert.equal(build.ok, true, JSON.stringify(build.problems));
    assert.match(await readFile(join(dir, 'second.wizard.html'), 'utf8'), /id="wizard-data"/);
    assert.equal(await frame.evaluate(() => window.__workbench.getState().wizardBuild?.ok), true);
    const back = await action('open_file', { path: name });
    assert.ok(JSON.stringify(back).includes('Pre-approval'));
    await frame.waitForFunction(text => document.getElementById('host-source').textContent === text, 'Save writes to ' + path);
    // "New model" of the page: no form, so it works in a frame that drops the submit of a form.
    await frame.getByRole('button', { name: 'Go to', exact: true }).click();
    await frame.locator('.goto-input').fill('New model');
    await page.keyboard.press('Enter');
    await frame.locator('#new-path').fill('third');
    await frame.locator('#new-path').press('Enter');
    await frame.waitForFunction(text => document.getElementById('host-source').textContent === text, 'Save writes to ' + join(dir, 'third.dmn'));
    assert.match(await readFile(join(dir, 'third.dmn'), 'utf8'), /definitions/);
    console.log('The assistant listed, made and opened models of the folder, and built a wizard. The page made a new model.');
    // The page follows a change of the open model on disk. With changes of its own it asks, and Save does not replace the file before the user chose.
    const third = join(dir, 'third.dmn');
    await writeFile(third, (await readFile(third, 'utf8')).replace(/(<definitions[^>]* name=")[^"]*"/, '$1Changed outside"'));
    await frame.waitForFunction(() => window.__workbench.getState().model?.name === 'Changed outside');
    await action('propose_change', { title: 'An input', operations: [{ op: 'add_input', name: 'Kept input', typeRef: 'number' }] });
    await frame.getByRole('button', { name: 'Accept', exact: true }).click();
    const outside = (await readFile(third, 'utf8')) + '\n<!-- from another program -->\n';
    await writeFile(third, outside);
    await frame.waitForFunction(() => window.__workbench.getState().diskChanged);
    await frame.getByRole('button', { name: 'Save', exact: true }).first().click();
    await frame.waitForFunction(() => window.__workbench.getState().toast?.text.includes('changed on disk'));
    assert.equal(await readFile(third, 'utf8'), outside);
    await frame.getByRole('button', { name: 'Keep my version', exact: true }).click();
    await frame.getByRole('button', { name: 'Save', exact: true }).first().click();
    await frame.waitForFunction(() => { const s = window.__workbench.getState(); return s.savedRev === s.rev; });
    assert.match(await readFile(third, 'utf8'), /Kept input/);
    console.log('The page read a model again after a change on disk, and kept its own version when the user chose that.');
    // A page that opens a model gets the list of the whole folder, so that "Go to" has the other models at once.
    frame = await open('file');
    await frame.waitForFunction(() => window.__workbench.getState().files.length >= 3);
  }
} finally {
  await browser?.close();
  await client?.close();
  await rm(dir, { recursive: true, force: true });
}
