import { chatName } from './chat-name';
/**
 * Which assistant the host of the page has. The host says it in `api/info`:
 *   `copilot` or `chatgpt`  the page can send contextual Ask requests and receive answers.
 *   `mcp`      a host with an MCP server: an assistant can use the actions and make proposals, but the page cannot
 *              send it a request. So the page shows no request buttons, and it uses neutral words.
 *   `none`     no assistant.
 * Each interactive host builds the UI with its own assistant name.
 */
export type AssistantKind = 'copilot' | 'chatgpt' | 'mcp' | 'none';

let kind: AssistantKind = 'copilot';

export function setAssistantKind(value: unknown) { kind = value === 'mcp' || value === 'none' || value === 'chatgpt' ? value : 'copilot'; }
export const assistantKind = () => kind;
/** True when the page can send requests to the assistant. */
export const hasChat = () => kind === 'copilot' || kind === 'chatgpt';
/** The assistant in the middle of a sentence. */
export const who = () => (hasChat() ? chatName : 'the assistant');
/** The assistant at the start of a sentence. */
export const Who = () => (hasChat() ? chatName : 'The assistant');
/** "Proposal from Copilot", or the neutral words. */
export const proposalFrom = () => (hasChat() ? `Proposal from ${chatName}` : 'Proposal from an assistant');
