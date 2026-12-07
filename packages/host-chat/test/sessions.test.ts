import { afterEach, expect, it, vi } from 'vitest';
import { Sessions } from '../src/sessions';

afterEach(() => vi.useRealTimers());

it('services queued requests in order with a full timeout for each', async () => {
  vi.useFakeTimers();
  const sessions = new Sessions();
  const { editorId, key } = sessions.open('file');
  const first = sessions.call(editorId, 'propose_change', {});
  const second = sessions.call(editorId, 'get_rule', {});
  const request = await sessions.next(editorId, key);
  expect(request?.action).toBe('propose_change');
  await vi.advanceTimersByTimeAsync(19_000);
  sessions.reply(editorId, key, request!.id, 'done');
  expect(await first).toBe('done');
  const next = await sessions.next(editorId, key);
  expect(next?.action).toBe('get_rule');
  await vi.advanceTimersByTimeAsync(19_999);
  const timedOut = expect(second).rejects.toThrow('did not reply');
  await vi.advanceTimersByTimeAsync(1);
  await timedOut;
  expect(() => sessions.reply(editorId, key, next!.id, true)).toThrow('expired');
});

it('waits when an answer is outstanding and wakes the next poll on reply', async () => {
  vi.useFakeTimers();
  const sessions = new Sessions();
  const { editorId, key } = sessions.open('local');
  const first = sessions.call(editorId, 'read', {});
  const delivered = await sessions.next(editorId, key);
  let answered = false;
  const poll = sessions.next(editorId, key).then(value => { answered = true; return value; });
  await vi.advanceTimersByTimeAsync(1_000);
  expect(answered).toBe(false);
  const second = sessions.call(editorId, 'next', {});
  sessions.reply(editorId, key, delivered!.id, true);
  expect((await poll)?.action).toBe('next');
  const disconnected = expect(second).rejects.toThrow('disconnected');
  sessions.close(editorId, key);
  await disconnected;
  await first;
});

it('rejects a wrong key and expires inactive editors', async () => {
  vi.useFakeTimers();
  const sessions = new Sessions();
  const { editorId, key } = sessions.open('loan');
  await expect(sessions.next(editorId, 'wrong')).rejects.toThrow('Invalid');
  expect(() => sessions.close(editorId, 'wrong')).toThrow('Invalid');
  const poll = sessions.next(editorId, key);
  await vi.advanceTimersByTimeAsync(12_000);
  expect(await poll).toBeNull();
  await vi.advanceTimersByTimeAsync(48_000);
  expect(() => sessions.call(editorId, 'read', {})).toThrow('closed');
});
