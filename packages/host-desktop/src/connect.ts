/**
 * What the dialog "Connect an assistant" shows: the address and the token of the MCP server, and the settings
 * text for a client. The text is made here, so that a test can check it.
 */
export interface Connection { url: string; token: string; /** False: the server answers a program of this computer without the token. Default true. */ tokenRequired?: boolean }
export interface ClientConfig {
  id: string;
  /** The program. */
  title: string;
  /** Where the user puts the text. */
  where: string;
  text: string;
}

export const SERVER_KEY = 'dmn-workbench';
const pretty = (value: unknown) => JSON.stringify(value, null, 2);

/** The command that starts the bridge (see bridge.ts): the program of the app, run as Node.js, with the bridge file. */
export interface BridgeCommand { command: string; args: string[] }
export const BRIDGE_ENV = { ELECTRON_RUN_AS_NODE: '1' };

/**
 * The first two forms start the bridge. They have no address and no token, so they stay right when the app
 * takes another port or a new token. The third form is for a program that connects to an address.
 */
export function clientConfigs({ url, token, tokenRequired = true }: Connection, bridge: BridgeCommand): ClientConfig[] {
  const started = { type: 'stdio', command: bridge.command, args: bridge.args, env: BRIDGE_ENV };
  const byAddress = tokenRequired ? { type: 'http', url, headers: { Authorization: `Bearer ${token}` } } : { type: 'http', url };
  return [
    { id: 'vscode', title: 'VS Code', where: 'Put this in the file .vscode/mcp.json of your project. Or run the command "MCP: Open User Configuration" in VS Code and put it there.', text: pretty({ servers: { [SERVER_KEY]: started } }) },
    { id: 'other', title: 'Other programs', where: 'Most programs take this form. The documents of your program say where the file is.', text: pretty({ mcpServers: { [SERVER_KEY]: { ...started, tools: ['*'] } } }) },
    { id: 'address', title: 'By address', where: tokenRequired ? 'For a program that connects to an address. This text has the token: keep it to yourself. It changes when the app takes another port or a new token.' : 'For a program that connects to an address. The token is switched off, so the text has the address only. It changes when the app takes another port.', text: pretty({ mcpServers: { [SERVER_KEY]: byAddress } }) },
  ];
}

/** The file that tells another program of this user where the running app listens (see main.ts). */
export interface ConnectionFile extends Connection { version: string; pid: number; folder: string | null }
