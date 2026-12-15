import { MOCK_TODAY } from '../../src/api/mock/clock';
import type { Store } from '../../src/api/mock/store';
import type { ISODate } from '../../src/domain/types';

/** Local calendar date on this Mac as YYYY-MM-DD. */
export function localIsoDate(now: Date = new Date()): ISODate {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns fixed MOCK_TODAY (2026-12-12) when Mira's demo seed data is loaded so seed dates
 * line up, and the real Mac system date for the creator's own workspace.
 */
export function serviceToday(store: Store, now: Date = new Date()): ISODate {
  return store.read().meta.demoClock ? MOCK_TODAY : localIsoDate(now);
}
