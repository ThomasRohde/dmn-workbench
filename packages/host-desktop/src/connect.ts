/**
 * What the dialog "Connect an assistant" shows: the address and the token of the MCP server, and the settings
 * text for a client. The text is made here, so that a test can check it.
 */
export interface Connection { url: string; token: string }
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

export function clientConfigs({ url, token }: Connection): ClientConfig[] {
  const server = { type: 'http', url, headers: { Authorization: `Bearer ${token}` } };
  return [
    { id: 'vscode', title: 'VS Code', where: 'The file .vscode/mcp.json of your project, or the command "MCP: Open User Configuration".', text: pretty({ servers: { [SERVER_KEY]: server } }) },
    { id: 'other', title: 'Other programs', where: 'Most programs take this form. See the documents of your program for the place of the file.', text: pretty({ mcpServers: { [SERVER_KEY]: server } }) },
  ];
}

/** The file that tells another program of this user where the running app listens (see main.ts). */
export interface ConnectionFile extends Connection { version: string; pid: number; folder: string | null }
