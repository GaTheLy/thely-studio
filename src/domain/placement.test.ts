import { expect, test } from 'vitest';
import { seedDb } from '../api/mock/seed';
import { checkPlacement, placeAt, placePiece } from './placement';
import type { Format, PlanIdea } from './types';

const db = seedDb();
const T = '2026-12-12';
const req = (format: Format, title = 'Test'): PlanIdea => ({ title, format, platforms: db.settings.templates[format].platforms, findIds: [] });

test('a short goes on the first day its shoot and edit fit, skipping the full week', () => {
  const p = placePiece(req('short'), db, T);
  expect(p.publishDate).toBe('2026-12-26');
  expect(p.work.map((w) => `${w.kind} ${w.date}`)).toEqual(['shoot 2026-12-23', 'edit 2026-12-24']);
});
test('a carousel has no work days and can go out tomorrow', () => {
  expect(placePiece(req('carousel'), db, T).publishDate).toBe('2026-12-13');
});
test('a long video keeps its working hours inside one week and skips Christmas', () => {
  const p = placePiece(req('long-video'), db, T);
  expect(p.publishDate).toBe('2026-12-29');
  expect(p.work.map((w) => w.date)).toEqual(['2026-12-23', '2026-12-24', '2026-12-26', '2026-12-27', '2026-12-28']);
});
test('two formats of one idea never share a day', () => {
  const a = placePiece(req('carousel'), db, T);
  const b = placePiece(req('short'), db, T, [a]);
  expect([a.publishDate, b.publishDate]).toEqual(['2026-12-13', '2026-12-26']);
});
test('a date picked in a full week is flagged with the next date that fits, and make it anyway', () => {
  const r = req('carousel');
  const c = checkPlacement(placeAt(r, '2026-12-16', db, T), r, db, T);
  expect(c.ok).toBe(false);
  // The week already holds 24 h of work; the carousel adds 2.
  expect(c.weeks).toEqual([{ weekStart: '2026-12-14', load: 26, weekly: 17 }]);
  expect(c.options.map((o) => o.id)).toEqual(['date', 'anyway']);
  expect(c.options[0]?.placement.publishDate).toBe('2026-12-13');
});
test('a day off picked by hand is allowed but flagged', () => {
  expect(placeAt(req('short'), '2026-12-25', db, T).dayOff).toBe(true);
});
test('a short on Mon 21 Dec shoots and edits in the full week before it, so it does not fit', () => {
  const r = req('short');
  const c = checkPlacement(placeAt(r, '2026-12-21', db, T), r, db, T);
  expect(c.ok).toBe(false);
  // Shoot Sat 19 and edit Sun 20 take the week of 14 Dec from 24 h to 27 h; the week of 21 Dec gets none of it.
  expect(c.weeks).toEqual([{ weekStart: '2026-12-14', load: 27, weekly: 17 }]);
});
test('a long video on Tue 22 Dec puts all 12 h in the week of 14 Dec, so it does not fit', () => {
  const r = req('long-video');
  const c = checkPlacement(placeAt(r, '2026-12-22', db, T), r, db, T);
  expect(c.ok).toBe(false);
  expect(c.weeks).toEqual([{ weekStart: '2026-12-14', load: 36, weekly: 17 }]);
  expect(c.options[0]?.placement.publishDate).toBe('2026-12-29');
});
test('every week a placement touches is checked and listed', () => {
  const r = req('long-video');
  const c = checkPlacement(placeAt(r, '2026-12-30', db, T), r, db, T);
  // Shoot Thu 24 and edit Sat 26 and Sun 27 in one week, edit Mon 28 in the next.
  expect(c.weeks.map((w) => [w.weekStart, w.load])).toEqual([['2026-12-21', 14.5], ['2026-12-28', 2.5]]);
  expect(c.ok).toBe(true);
});
test('a slot already taken counts by its own work dates, not its publish week', () => {
  // A short for Mon 28 Dec shoots and edits on Sat 26 and Sun 27, in the week of 21 Dec.
  const taken = placeAt(req('short'), '2026-12-28', db, T);
  const r = req('long-video');
  const c = checkPlacement(placeAt(r, '2026-12-30', db, T), r, db, T, [taken]);
  expect(c.weeks.map((w) => [w.weekStart, w.load])).toEqual([['2026-12-21', 17.5], ['2026-12-28', 2.5]]);
  expect(c.ok).toBe(false);
});
test('a date too soon for the work is flagged, with the next date that fits and make it anyway', () => {
  const r = req('short');
  const p = placeAt(r, '2026-12-14', db, T);
  // Only the edit fits, on Sun 13; the shoot would be today or earlier.
  expect(p.tooSoon).toBe(true);
  expect(p.work.map((w) => `${w.kind} ${w.date}`)).toEqual(['edit 2026-12-13']);
  const c = checkPlacement(p, r, db, T);
  expect(c.ok).toBe(false);
  expect(c.noTime).toBe("There isn't time to shoot and edit before Mon 14.");
  expect(c.options.map((o) => o.id)).toEqual(['date', 'anyway']);
  expect(c.options[0]?.placement.publishDate).toBe('2026-12-26');
});
