import type { BrowserWindow, IpcMain } from 'electron';
import type { DbEvent } from '../../src/api/types';
import type { CdeService, IpcCallResult } from './service';

export const IPC_CALL_CHANNEL = 'cde:call';
export const IPC_EVENT_CHANNEL = 'cde:event';
export const IPC_TODAY_CHANNEL = 'cde:today';

/**
 * Wires the single typed IPC channel (`cde:call`), synchronous `cde:today`,
 * and `cde:event` broadcasts to every open Electron window.
 */
export function registerIpc(
  ipcMain: Pick<IpcMain, 'handle' | 'on' | 'removeHandler' | 'removeAllListeners'>,
  service: CdeService,
  getWindows: () => Pick<BrowserWindow, 'isDestroyed' | 'webContents'>[],
): () => void {
  ipcMain.handle(IPC_CALL_CHANNEL, async (_event, method: unknown, args: unknown): Promise<IpcCallResult> => {
    if (typeof method !== 'string' || !Array.isArray(args)) {
      return { ok: false, error: 'Invalid IPC request.' };
    }
    return service.dispatch(method, args);
  });

  ipcMain.on(IPC_TODAY_CHANNEL, (event) => {
    event.returnValue = service.api.today();
  });

  const unsubscribe = service.api.subscribe((ev: DbEvent) => {
    for (const win of getWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send(IPC_EVENT_CHANNEL, ev);
      }
    }
  });

  return () => {
    unsubscribe();
    ipcMain.removeHandler(IPC_CALL_CHANNEL);
    ipcMain.removeAllListeners(IPC_TODAY_CHANNEL);
  };
}
