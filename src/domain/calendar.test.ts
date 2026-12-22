import { expect, test } from 'vitest';
import { seedDb } from '../api/mock/seed';
import { agendaDays, agendaRange, stepAgenda } from './calendar';

test('agenda ranges: the Monday-to-Sunday week, or the whole month', () => {
  expect(agendaRange('week', '2026-12-17')).toEqual({ from: '2026-12-14', to: '2026-12-20' });
  expect(agendaRange('month', '2026-12-17')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  expect(agendaRange('month', '2027-02-10')).toEqual({ from: '2027-02-01', to: '2027-02-28' });
  expect(stepAgenda('week', '2026-12-17', 1)).toBe('2026-12-21');
  expect(stepAgenda('month', '2026-12-17', 1)).toBe('2027-01-01');
  expect(stepAgenda('month', '2026-01-31', -1)).toBe('2025-12-01');
});

test('agenda days: every day in order, empty ones too, days off marked, items on their day', () => {
  const db = seedDb();
  const week = agendaDays(agendaRange('week', '2026-12-14'), db);
  expect(week.map((d) => d.date)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
  expect(week[0]?.items.some((i) => i.kind === 'work' && i.work === 'shoot' && i.pieceId === 'piece-dot-product')).toBe(true);
  expect(week.every((d) => d.items.every((i) => i.date === d.date))).toBe(true);
  const xmas = agendaDays({ from: '2026-12-24', to: '2026-12-26' }, db);
  expect(xmas.map((d) => d.off)).toEqual([false, true, false]);
  const empty = { ...db, outputs: {}, blocks: {} };
  expect(agendaDays(agendaRange('week', '2026-12-14'), empty).every((d) => d.items.length === 0)).toBe(true);
});

test('dates in the address and month titles', async () => {
  const { fmtMonth, isDate, monthName } = await import('./dates');
  expect([isDate('2026-12-14'), isDate('2026-12'), isDate(null), isDate('14 Dec')]).toEqual([true, false, false, false]);
  expect([monthName('2026-12'), fmtMonth('2027-01')]).toEqual(['December', 'January 2027']);
});

test('a week in few characters for the phone', async () => {
  const { fmtWeek } = await import('./dates');
  expect(fmtWeek('2026-12-14', '2026-12-20')).toBe('14 to 20 Dec');
  expect(fmtWeek('2026-12-28', '2027-01-03')).toBe('28 Dec to 3 Jan');
});

test('counts say "1 piece", never "1 pieces"', async () => {
  const { count } = await import('./dates');
  expect([count(1, 'piece'), count(3, 'piece'), count(1200, 'word'), count(1, 'day')]).toEqual(['1 piece', '3 pieces', '1,200 words', '1 day']);
});
