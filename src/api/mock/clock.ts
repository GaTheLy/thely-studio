import type { ISODate, ISODateTime } from '../../domain/types';

/** "Today" in the mock, so seed data always lines up. Domain code takes this as an argument. */
export const MOCK_TODAY: ISODate = '2026-12-12';

/**
 * Mock "now": the fixed date with the real time of day, for receipts and messages.
 * Never before 08:30, so it always reads as after the seed's morning changes.
 * Order comes from insertion, not from this value.
 */
export const mockNow = (): ISODateTime => {
  const time = new Date().toTimeString().slice(0, 5);
  return `${MOCK_TODAY}T${time < '08:30' ? '08:30' : time}`;
};
