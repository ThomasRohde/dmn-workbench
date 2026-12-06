/** Opt-in test against a signed-in local Codex runtime. The browser bridge and the model share one ephemeral chat's MCP connection. */
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { once } from 'node:events';

export async function connectLive(cwd, releaseServer) {
  const child = process.platform === 'win32'
    ? spawn('cmd.exe', ['/d', '/c', 'codex app-server'], { cwd, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
    : spawn('codex', ['app-server'], { cwd, stdio: ['pipe', 'pipe', 'ignore'] });
  const reader = createInterface({ input: child.stdout });
  const pending = new Map(), turns = new Map();
  let nextId = 0, threadId;
  const send = msg => child.stdin.write(JSON.stringify(msg) + '\n');
  function rpc(method, params) {
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(new Error('Timed out: ' + method)); }, 90_000);
      pending.set(id, msg => {
        clearTimeout(timer);
        if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
      });
      send({ method, params, id });
    });
  }
  reader.on('line', line => {
    const msg = JSON.parse(line);
    if (pending.has(msg.id) && !msg.method) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'turn/completed') turns.set(msg.params.turn.id, msg.params.turn);
    if (msg.method === 'item/completed') {
      const { item } = msg.params;
      if (item.type === 'mcpToolCall') console.log('Live tool:', item.tool, item.status, item.error?.message ?? '');
      if (item.type === 'agentMessage') console.log('Live response:', item.text.slice(0, 650));
    }
  });
  const closed = once(child, 'close');
  async function close() {
    child.stdin.end();
    await closed;
  }
  try {
    await rpc('initialize', { clientInfo: { name: 'dmn-workbench-live-test', version: '1' }, capabilities: { experimentalApi: true } });
    send({ method: 'initialized' });
    const server = releaseServer ? 'dmn-release-check' : 'dmn-workbench';
    const started = await rpc('thread/start', { cwd, ephemeral: true, approvalPolicy: 'on-request', approvalsReviewer: 'auto_review', sandbox: 'read-only',
      ...(releaseServer && { config: { ['mcp_servers.' + server]: { command: process.execPath, args: [releaseServer], env: { DMN_WORKBENCH_SAMPLE_DIR: join(cwd, 'practice') } } } }),
      developerInstructions: 'Use only the ' + server + ' MCP server for this loan model. Answer the workbench panel when asked. Leave all file writes and proposal acceptance to the person in the editor.' });
    threadId = started.thread.id;
    const inventory = await rpc('mcpServerStatus/list', { threadId, serverName: server, detail: 'toolsAndAuthOnly' });
    const found = inventory.data.find(s => s.name === server);
    if (!found?.tools.open_dmn) throw new Error('Install the built plugin in the local marketplace before running the live test.');
    return {
      listTools: async () => ({ tools: Object.values(found.tools) }),
      readResource: ({ uri }) => rpc('mcpServer/resource/read', { threadId, server, uri }),
      callTool: ({ name, ...params }) => rpc('mcpServer/tool/call', { threadId, server, tool: name, ...params }),
      async sendMessage(text) {
        const { turn } = await rpc('turn/start', { threadId, input: [{ type: 'text', text, text_elements: [] }] });
        return turn.id;
      },
      async waitTurn(id) {
        const deadline = Date.now() + 180_000;
        while (!turns.has(id) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 200));
        const turn = turns.get(id);
        if (turn?.status !== 'completed') throw new Error('Live chat did not complete: ' + JSON.stringify(turn?.error ?? turn?.status ?? 'timeout'));
      },
      close,
    };
  } catch (error) { await close(); throw error; }
}
