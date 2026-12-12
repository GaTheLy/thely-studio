import type { ISODate, ISODateTime } from '../../domain/types';

/** "Today" in the mock, so seed data always lines up. Domain code takes this as an argument. */
export const MOCK_TODAY: ISODate = '2026-12-12';

/** Mock "now": the fixed date with the real time of day, for receipts and messages. */
export const mockNow = (): ISODateTime => `${MOCK_TODAY}T${new Date().toTimeString().slice(0, 5)}`;
