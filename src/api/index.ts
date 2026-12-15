import { createIpcApi } from './ipc';
import { createMockApi } from './mock';
import type { CdeApi } from './types';

/**
 * The active backend:
 * - In the Electron Mac app (`window.cde` injected by preload), talk to the main process over IPC.
 * - In the browser demo (`npm run dev`), use the in-memory mock persisted to localStorage.
 */
export const api: CdeApi =
  typeof window !== 'undefined' && window.cde
    ? createIpcApi(window.cde)
    : createMockApi({ storage: localStorage });

export type { CdeApi, DbEvent } from './types';
