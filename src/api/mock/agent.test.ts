import { expect, test } from 'vitest';
import { createMockApi } from '.';
import { seedDb } from './seed';
import { parseDay, parseMove, parseTime } from './intents';

const TODAY = '2026-12-12';
const fast = () => createMockApi({ latency: [0, 0], agentDelay: [0, 0] });
const settle = () => new Promise((r) => setTimeout(r, 20));
const last = async (api: ReturnType<typeof fast>) => (await api.getThread('board')).at(-1);

test('reads days and times', () => {
  expect(parseDay('Saturday', TODAY)).toBe('2026-12-19');
  expect(parseDay('fri 25', TODAY)).toBe('2026-12-25');
  expect(parseDay('19 Dec at 10:00', TODAY)).toBe('2026-12-19');
  expect(parseDay('tomorrow', TODAY)).toBe('2026-12-13');
  expect(parseDay('the 3rd', TODAY)).toBe('2027-01-03');
  expect(parseDay('soon', TODAY)).toBeUndefined();
  expect(parseTime('at 10:30')).toBe('10:30');
  expect(parseTime('7pm')).toBe('19:00');
});

test('finds the post to move', () => {
  const db = seedDb();
  expect(parseMove('Move the backprop explanation to Saturday', db, TODAY)).toEqual({ ok: true, outputId: 'out-mr-youtube', to: '2026-12-19T19:00' });
  expect(parseMove('move the backprop explanation teaser to wed 16 at 8:30', db, TODAY)).toEqual({ ok: true, outputId: 'out-mr-teaser', to: '2026-12-16T08:30' });
  expect(parseMove('move it to friday', db, TODAY)).toEqual({ ok: false, reason: 'piece' });
  expect(parseMove('what should I post?', db, TODAY)).toBeNull();
});

test('moves a post from the board chat, with a receipt and a warning about the teaser', async () => {
  const api = fast();
  await api.sendMessage('board', 'Move the backprop explanation to Saturday');
  await settle();
  const msg = await last(api);
  expect(msg?.text).toContain('Moved "The backprop explanation that finally stuck" to Sat 19 Dec at 19:00.');
  expect(msg?.text).toContain('The LinkedIn teaser still goes out before it, on Thu 17');
  const db = await api.getSnapshot();
  expect(db.outputs['out-mr-youtube']?.scheduledAt).toBe('2026-12-19T19:00');
  expect(db.outputs['out-mr-teaser']?.scheduledAt).toBe('2026-12-17T08:30');
  const change = msg?.changeIds[0] ? db.changes[msg.changeIds[0]] : undefined;
  expect(change).toMatchObject({ tool: 'reschedule', detail: 'Fri 18 → Sat 19 Dec, 19:00' });
});

test('asks before a day off, and only moves on yes', async () => {
  const api = fast();
  await api.sendMessage('board', 'move the AI tutors video to Fri 25');
  await settle();
  expect((await last(api))?.text).toBe("Fri 25 is a day off, so I haven't moved anything. Move it there anyway?");
  expect((await api.getSnapshot()).outputs['out-nt-youtube']?.scheduledAt).toBe('2026-12-22T19:00');
  await api.sendMessage('board', 'no');
  await settle();
  expect((await last(api))?.text).toBe('Nothing moved.');
  await api.sendMessage('board', 'move the AI tutors video to Fri 25');
  await settle();
  await api.sendMessage('board', 'yes');
  await settle();
  expect((await api.getSnapshot()).outputs['out-nt-youtube']?.scheduledAt).toBe('2026-12-25T19:00');
});

test('raises the slip each morning on the board and the piece thread', async () => {
  const api = fast();
  const board = await api.getThread('board');
  expect(board.at(-1)?.text).toContain('"Film the 2 missing B-roll shots" is overdue');
  expect(await api.getThread('piece:piece-backprop')).toHaveLength(1);
});
