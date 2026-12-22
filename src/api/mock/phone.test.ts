import { expect, test } from 'vitest';
import { createMockApi } from '.';
import { brollRows } from '../../domain/edit';
import { nextShot } from '../../domain/phone';

const settle = () => new Promise((r) => setTimeout(r, 20));
const fast = () => createMockApi({ latency: [0, 0], agentDelay: [0, 0] });

test('a take filmed on the phone lands in the footage folder and on its shot; keeping another changes which one is kept', async () => {
  const api = fast();
  const shot = nextShot(await api.getSnapshot(), 'piece-dot-product');
  if (!shot) throw new Error('no shot');
  const first = await api.recordTake(shot.id);
  const second = await api.recordTake(shot.id);
  await api.keepTake(shot.id, second);
  const db = await api.getSnapshot();
  const takes = db.shots[shot.id]?.takes ?? [];
  const name = `SC${String(shot.order).padStart(2, '0')}`;
  const before = (await fast().getSnapshot()).pieces['piece-dot-product']?.footage?.filter((f) => f.name.startsWith(name)).length ?? 0;
  const clip = (n: number) => `${name}_T${before + n}.mov`;
  expect(takes.map((t) => [t.id, t.clip, t.kept])).toEqual([[first, clip(1), false], [second, clip(2), true]]);
  // M8's done check: the Mac's shot list ("Take 2 of 2") and its Edit tab read the same kept take.
  expect(takes.findIndex((t) => t.kept) + 1).toBe(2);
  expect(brollRows(await api.getSnapshot(), 'piece-dot-product').find((r) => r.shotId === shot.id)?.take).toBe('take 2 of 2');
  expect(db.pieces['piece-dot-product']?.footage?.filter((f) => f.name.startsWith(name)).map((f) => f.name).slice(-2)).toEqual([clip(1), clip(2)]);
  expect(db.shots[shot.id]?.done).toBe(true);
  // User writes from the phone leave no agent receipts.
  expect(Object.values(db.changes).some((c) => c.target?.id === shot.id)).toBe(false);
});

test('a link from the share sheet lands in Finds with its note; anything else is refused', async () => {
  const api = fast();
  const id = await api.saveFind({ url: 'https://www.reddit.com/r/Breadit/comments/abc/', note: 'Steam trick for crust' });
  const find = (await api.getSnapshot()).finds[id];
  expect([find?.title, find?.source, find?.url, find?.why]).toEqual(['Steam trick for crust', 'reddit.com', 'https://www.reddit.com/r/Breadit/comments/abc/', 'Saved from your phone']);
  await expect(api.saveFind({ url: 'not a link' })).rejects.toThrow("That isn't a link.");
});

test('an idea captured on the phone is a new idea, marked as from the phone', async () => {
  const api = fast();
  const id = await api.createIdea({ title: 'Why I stopped using a standing desk', fromPhone: true });
  const idea = (await api.getSnapshot()).ideas[id];
  expect([idea?.fromPhone, idea?.createdBy]).toEqual([true, 'user']);
});

test('while the Mac is asleep, messages wait; waking answers them in order, once', async () => {
  const api = fast();
  await api.setMacAsleep(true);
  await api.sendMessage('board', 'Move the backprop explanation to Saturday');
  await api.sendMessage('ideas', 'Research: a week as an AI engineer');
  await settle();
  let db = await api.getSnapshot();
  const sent = Object.values(db.messages).filter((m) => m.waiting);
  expect(sent.map((m) => m.thread)).toEqual(['board', 'ideas']);
  expect((await api.getThread('board')).some((m) => m.text.startsWith('Moved "The backprop explanation'))).toBe(false);
  expect(db.outputs['out-mr-youtube']?.scheduledAt).not.toBe('2026-12-19T19:00');
  await api.setMacAsleep(false);
  await api.setMacAsleep(false);
  await settle();
  db = await api.getSnapshot();
  expect(Object.values(db.messages).some((m) => m.waiting)).toBe(false);
  expect(db.outputs['out-mr-youtube']?.scheduledAt).toBe('2026-12-19T19:00');
  expect((await api.getThread('board')).filter((m) => m.text.startsWith('Moved "The backprop explanation')).length).toBe(1);
});

test('sleeping and waking again while waiting messages are answered never answers one twice', async () => {
  const agentReplies = async (race: boolean) => {
    const api = fast();
    await api.setMacAsleep(true);
    await api.sendMessage('board', 'Move the backprop explanation to Saturday');
    await api.sendMessage('ideas', 'Research: a week as an AI engineer');
    if (race) await Promise.all([api.setMacAsleep(false), api.setMacAsleep(true), api.setMacAsleep(false)]);
    else await api.setMacAsleep(false);
    await settle();
    const db = await api.getSnapshot();
    expect(Object.values(db.messages).some((m) => m.waiting)).toBe(false);
    return Object.values(db.messages).filter((m) => m.role === 'agent').length;
  };
  expect(await agentReplies(true)).toBe(await agentReplies(false));
});
