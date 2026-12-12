import { createMockApi } from './mock';
import type { CdeApi } from './types';

/** The active backend. Phase 1: the in-memory mock, persisted to localStorage. */
export const api: CdeApi = createMockApi({ storage: localStorage });
export type { CdeApi, DbEvent } from './types';
