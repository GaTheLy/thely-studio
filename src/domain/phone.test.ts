import { expect, test } from 'vitest';
import { seedDb } from '../api/mock/seed';
import { nextShoot, nextShot, reminders, shootGroups, takeName } from './phone';

const T = '2026-12-12';

test('the next shoot is the earliest from today on', () => {
  const db = seedDb();
  expect([nextShoot(db, T)?.pieceId, nextShoot(db, T)?.date]).toEqual(['piece-shortcut', '2026-12-14']);
  expect(nextShoot(db, '2026-12-20')).toBeUndefined();
});

test("a shoot's shots split into camera and screen recordings, in order; the next is the first with no takes", () => {
  const db = seedDb();
  const { camera, screen } = shootGroups(db, 'piece-shortcut');
  expect(camera.length + screen.length).toBe(9);
  expect(screen.every((s) => s.framing === 'screen')).toBe(true);
  expect(camera.map((s) => s.order)).toEqual([...camera.map((s) => s.order)].sort((a, b) => a - b));
  expect(nextShot(db, 'piece-shortcut')?.takes).toEqual([]);
});

test('a take is named so Match by name finds its shot', () => {
  expect(takeName({ order: 3, takes: [] })).toBe('SC03_T1.mov');
  expect(takeName({ order: 12, takes: [{ id: 't', clip: 'x', durationSec: 1, kept: true }] })).toBe('SC12_T2.mov');
  // A name already in the footage folder is skipped, never reused.
  expect(takeName({ order: 3, takes: [] }, ['SC03_T1.mov', 'SC03_T2.mov'])).toBe('SC03_T3.mov');
});

test('the phone shows only posts with a reminder set, and counts the ones without', () => {
  const r = reminders(seedDb(), T);
  expect(r.today).toEqual([]);
  expect(r.upcoming.map((o) => [o.pieceId, o.scheduledAt])).toEqual([['piece-subscriptions', '2026-12-15T08:30']]);
  expect(r.unset).toBeGreaterThan(0);
});
