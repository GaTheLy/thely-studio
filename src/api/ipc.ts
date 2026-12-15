import { CDE_CALL_METHODS, type CdeBridge, type CdeCallMethod } from './bridge';
import { chooseFolder } from './mock/folders';
import type { CdeApi } from './types';

/**
 * CdeApi client for Electron renderer windows.
 * Forwards every async method across the single typed `cde:call` IPC channel
 * and subscribes to main-process `cde:event` broadcasts.
 */
export function createIpcApi(bridge: CdeBridge): CdeApi {
  const calls = {} as Record<CdeCallMethod, (...args: unknown[]) => Promise<unknown>>;
  for (const method of CDE_CALL_METHODS) {
    calls[method] = (...args: unknown[]) =>
      bridge.call(method, args as Parameters<CdeApi[typeof method]>);
  }

  return {
    ...(calls as unknown as Omit<CdeApi, 'today' | 'subscribe'>),
    // Until P2.5 wires the native Mac folder dialog in the main process, keep the renderer picker.
    chooseFolder: (kind) => chooseFolder(kind),
    today: () => bridge.today(),
    subscribe: (listener) => bridge.on(listener),
  };
}
