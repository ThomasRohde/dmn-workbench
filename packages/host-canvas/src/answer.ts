/**
 * The answer of the Copilot agent to a request of the page.
 *
 * `sendAndWait` gives only the last message of the agent. In one turn the agent can write more than one message
 * (some text, then tool calls, then more text), and the last one is often only the end of the answer. So the
 * messages of the turn are collected and put together.
 */

/** The part of the Copilot session that is used here. */
export interface AskSession {
  sendAndWait(options: { prompt: string }, timeout: number): Promise<{ data?: { content?: unknown } } | undefined>;
  /** Gives a function that stops the subscription. An older SDK can be without it. */
  on?(type: 'assistant.message', handler: (event: { data?: { content?: unknown; agentId?: unknown } }) => void): (() => void) | void;
}

/** Sends the request and gives the whole text that the agent wrote in that turn. Empty when it wrote none. */
export async function askSession(session: AskSession, prompt: string, timeout: number): Promise<string> {
  const parts: string[] = [];
  const add = (content: unknown) => {
    const text = typeof content === 'string' ? content.trim() : '';
    // the last message comes two times: as an event, and as the result of sendAndWait
    if (text && parts[parts.length - 1] !== text) parts.push(text);
  };
  let stop: (() => void) | void = undefined;
  try {
    // a message with an agent id is from a helper agent of the turn: its text is not part of the answer
    stop = session.on?.('assistant.message', event => { if (!event?.data?.agentId) add(event?.data?.content); });
  } catch { /* without events, the last message is the answer */ }
  try {
    const reply = await session.sendAndWait({ prompt }, timeout);
    add(reply?.data?.content);
    return parts.join('\n\n');
  } finally {
    try { stop?.(); } catch { /* the session is closed */ }
  }
}
