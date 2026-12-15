import { createIpcApi } from './ipc';
import { createMockApi } from './mock';
import { createRemoteApi } from './remote';
import type { CdeApi } from './types';

declare global {
  interface Window {
    __CDE_REMOTE__?: boolean;
  }
}

/**
 * The active backend:
 * - In the Electron Mac app (`window.cde` injected by preload), talk to the main process over IPC.
 * - On a paired phone browser served by the Mac companion (`window.__CDE_REMOTE__`), talk over HTTP + SSE.
 * - In the browser demo (`npm run dev`), use the in-memory mock persisted to localStorage.
 */
export const api: CdeApi =
  typeof window !== 'undefined' && window.cde
    ? createIpcApi(window.cde)
    : typeof window !== 'undefined' && window.__CDE_REMOTE__
      ? createRemoteApi()
      : createMockApi({ storage: localStorage });

export type { CdeApi, DbEvent } from './types';
