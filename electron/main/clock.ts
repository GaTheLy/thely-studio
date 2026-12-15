import { MOCK_TODAY, mockNow } from '../../src/api/mock/clock';
import type { Store } from '../../src/api/mock/store';
import type { ISODate, ISODateTime } from '../../src/domain/types';

/** Local calendar date on this Mac as YYYY-MM-DD. */
export function localIsoDate(now: Date = new Date()): ISODate {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Local date-time on this Mac as YYYY-MM-DDTHH:MM. */
export function localIsoDateTime(now: Date = new Date()): ISODateTime {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${localIsoDate(now)}T${hh}:${mm}`;
}

/**
 * Returns fixed MOCK_TODAY (2026-12-12) when Mira's demo seed data is loaded so seed dates
 * line up, and the real Mac system date for the creator's own workspace.
 */
export function serviceToday(store: Store, now: Date = new Date()): ISODate {
  return store.read().meta.demoClock ? MOCK_TODAY : localIsoDate(now);
}

/**
 * Returns a timestamp matching `serviceToday(store)`: mockNow() on demo data,
 * real Mac local date-time on the creator's own workspace.
 */
export function serviceNow(store: Store, now: Date = new Date()): ISODateTime {
  return store.read().meta.demoClock ? mockNow() : localIsoDateTime(now);
}
