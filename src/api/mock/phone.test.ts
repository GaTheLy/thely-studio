import { expect, test } from 'vitest';
import { createMockApi } from '.';
import { brollRows } from '../../domain/edit';
import { nextShot } from '../../domain/phone';

const fast = () => createMockApi({ latency: [0, 0], agentDelay: [0, 0] });

test('a take filmed on the phone lands in the footage folder and on its shot; keeping another changes which one is kept', async () => {
  const api = fast();
  const shot = nextShot(await api.getSnapshot(), 'piece-shortcut');
  if (!shot) throw new Error('no shot');
  const first = await api.recordTake(shot.id);
  const second = await api.recordTake(shot.id);
  await api.keepTake(shot.id, second);
  const db = await api.getSnapshot();
  const takes = db.shots[shot.id]?.takes ?? [];
  const name = `SC${String(shot.order).padStart(2, '0')}`;
  const before = (await fast().getSnapshot()).pieces['piece-shortcut']?.footage?.filter((f) => f.name.startsWith(name)).length ?? 0;
  const clip = (n: number) => `${name}_T${before + n}.mov`;
  expect(takes.map((t) => [t.id, t.clip, t.kept])).toEqual([[first, clip(1), false], [second, clip(2), true]]);
  // M8's done check: the Mac's shot list ("Take 2 of 2") and its Edit tab read the same kept take.
  expect(takes.findIndex((t) => t.kept) + 1).toBe(2);
  expect(brollRows(await api.getSnapshot(), 'piece-shortcut').find((r) => r.shotId === shot.id)?.take).toBe('take 2 of 2');
  expect(db.pieces['piece-shortcut']?.footage?.filter((f) => f.name.startsWith(name)).map((f) => f.name).slice(-2)).toEqual([clip(1), clip(2)]);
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
