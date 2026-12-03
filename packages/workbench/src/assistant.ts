/**
 * Which assistant the host of the page has. The host says it in `api/info`:
 *   `copilot`  the Copilot canvas: the page can send requests ("Ask"), and the answers come back.
 *   `mcp`      a host with an MCP server: an assistant can use the actions and make proposals, but the page cannot
 *              send it a request. So the page shows no request buttons, and it uses neutral words.
 *   `none`     no assistant.
 * Only with `copilot` does the page show the word Copilot.
 */
export type AssistantKind = 'copilot' | 'mcp' | 'none';

let kind: AssistantKind = 'copilot';

export function setAssistantKind(value: unknown) { kind = value === 'mcp' || value === 'none' ? value : 'copilot'; }
export const assistantKind = () => kind;
/** True when the page can send requests to the assistant. */
export const hasChat = () => kind === 'copilot';
/** The assistant in the middle of a sentence. */
export const who = () => (hasChat() ? 'Copilot' : 'the assistant');
/** The assistant at the start of a sentence. */
export const Who = () => (hasChat() ? 'Copilot' : 'The assistant');
/** "Proposal from Copilot", or the neutral words. */
export const proposalFrom = () => (hasChat() ? 'Proposal from Copilot' : 'Proposal from an assistant');
