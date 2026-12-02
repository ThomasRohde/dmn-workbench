/**
 * The answer of the Copilot agent to a request of the page.
 *
 * `sendAndWait` gives only the last message of the agent. In one turn the agent can write more than one message
 * (some text, then tool calls, then more text), and the last one is often only the end of the answer. So the
 * messages of the turn are collected and put together.
 */

/** A message of the agent, as the Copilot SDK gives it. */
export interface AssistantMessage {
  data?: {
    content?: unknown;
    /** Set on a message of a helper agent of the turn. */
    agentId?: unknown;
    /** The id of the user message that started the turn. It is the same on every message of one turn. */
    originatingMessageId?: unknown;
  };
}

/** The part of the Copilot session that is used here. */
export interface AskSession {
  sendAndWait(options: { prompt: string }, timeout: number): Promise<AssistantMessage | undefined>;
  /** Gives a function that stops the subscription. An older SDK can be without it. */
  on?(type: 'assistant.message', handler: (event: AssistantMessage) => void): (() => void) | void;
}

/** Sends the request and gives the whole text that the agent wrote in that turn. Empty when it wrote none. */
export async function askSession(session: AskSession, prompt: string, timeout: number): Promise<string> {
  const heard: { turn: unknown; text: string }[] = [];
  const textOf = (message: AssistantMessage | undefined) => (typeof message?.data?.content === 'string' ? message.data.content.trim() : '');
  let stop: (() => void) | void = undefined;
  try {
    // a message with an agent id is from a helper agent of the turn: its text is not part of the answer
    stop = session.on?.('assistant.message', event => {
      if (!event?.data?.agentId && textOf(event)) heard.push({ turn: event.data?.originatingMessageId, text: textOf(event) });
    });
  } catch { /* without events, the last message is the answer */ }
  try {
    const reply = await session.sendAndWait({ prompt }, timeout);
    // The events are for the whole session: another request of the page, or the chat, can run at the same time.
    // Only the messages of the turn of this request count. The last message says which turn that is. When it does
    // not say, nothing shows which messages belong to this request: then the last message alone is the answer.
    const turn = reply?.data?.originatingMessageId;
    const parts = turn === undefined || turn === null ? [] : heard.filter(m => m.turn === turn).map(m => m.text);
    // the last message comes two times: as an event, and as the result of sendAndWait
    const last = textOf(reply);
    if (last && parts[parts.length - 1] !== last) parts.push(last);
    return parts.join('\n\n');
  } finally {
    try { stop?.(); } catch { /* the session is closed */ }
  }
}
