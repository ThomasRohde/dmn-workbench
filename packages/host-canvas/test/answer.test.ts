import { describe, expect, it } from 'vitest';
import { askSession, type AskSession, type AssistantMessage } from '../src/answer';

type Handler = (event: AssistantMessage) => void;
type Data = NonNullable<AssistantMessage['data']>;

/**
 * A session that writes the given messages during the turn and gives the last message of turn `turn` as the result.
 * A message without `originatingMessageId` gets the id of the turn.
 */
function fakeSession(messages: Data[], { turn = 'm1', fail }: { turn?: string | null; fail?: Error } = {}) {
  const handlers = new Set<Handler>();
  const all = messages.map(m => (turn === null || 'originatingMessageId' in m ? m : { ...m, originatingMessageId: turn }));
  const session: AskSession & { subscribers(): number } = {
    subscribers: () => handlers.size,
    on(_type, handler) { handlers.add(handler); return () => { handlers.delete(handler); }; },
    async sendAndWait() {
      for (const data of all) for (const handler of handlers) handler({ data });
      if (fail) throw fail;
      const last = all.filter(m => !m.agentId && (turn === null || m.originatingMessageId === turn)).pop();
      return last ? { data: last } : undefined;
    },
  };
  return session;
}

describe('the answer of the agent to a request of the page', () => {
  it('has every message of the turn, in order', async () => {
    const session = fakeSession([{ content: 'The decision has three rules.' }, { content: '' }, { content: 'Rule 2 matches a score of 620.' }]);
    expect(await askSession(session, 'Explain', 1000)).toBe('The decision has three rules.\n\nRule 2 matches a score of 620.');
    expect(session.subscribers()).toBe(0);
  });
  it('has one message one time', async () => {
    expect(await askSession(fakeSession([{ content: 'Done.' }]), 'Explain', 1000)).toBe('Done.');
  });
  it('leaves out the text of a helper agent', async () => {
    const session = fakeSession([{ content: 'I look at the table.' }, { content: 'notes of the helper', agentId: 'a1' }, { content: 'It is complete.' }]);
    expect(await askSession(session, 'Check', 1000)).toBe('I look at the table.\n\nIt is complete.');
  });
  it('leaves out the messages of another request that runs at the same time', async () => {
    const session = fakeSession([
      { content: 'Answer to the other request.', originatingMessageId: 'm0' },
      { content: 'First part.' },
      { content: 'More for the other request.', originatingMessageId: 'm0' },
      { content: 'Second part.' },
    ]);
    expect(await askSession(session, 'Explain', 1000)).toBe('First part.\n\nSecond part.');
  });
  it('gives only the last message when the messages do not say which turn they belong to', async () => {
    const session = fakeSession([{ content: 'Part one.' }, { content: 'Part two.' }], { turn: null });
    expect(await askSession(session, 'Explain', 1000)).toBe('Part two.');
  });
  it('is empty when the agent wrote nothing', async () => {
    expect(await askSession(fakeSession([]), 'Explain', 1000)).toBe('');
  });
  it('works with a session that has no events', async () => {
    const session: AskSession = { sendAndWait: async () => ({ data: { content: 'Only the last message.' } }) };
    expect(await askSession(session, 'Explain', 1000)).toBe('Only the last message.');
  });
  it('stops listening when the request fails', async () => {
    const session = fakeSession([{ content: 'Part one.' }], { fail: new Error('Timeout after 600000ms') });
    await expect(askSession(session, 'Explain', 1000)).rejects.toThrow('Timeout');
    expect(session.subscribers()).toBe(0);
  });
});
