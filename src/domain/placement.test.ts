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
  expect(c.load).toBe(26);
  expect(c.options.map((o) => o.id)).toEqual(['date', 'anyway']);
  expect(c.options[0]?.placement.publishDate).toBe('2026-12-13');
});
test('a day off picked by hand is allowed but flagged', () => {
  expect(placeAt(req('short'), '2026-12-25', db, T).dayOff).toBe(true);
});
