import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron';
import type { CdeBridge, CdeCallMethod } from '../../src/api/bridge';
import type { CdeApi, DbEvent } from '../../src/api/types';
import type { ISODate } from '../../src/domain/types';

type IpcCallResult = { ok: true; value: unknown } | { ok: false; error: string };

const bridge: CdeBridge = {
  platform: process.platform,
  today(): ISODate {
    return ipcRenderer.sendSync('cde:today') as ISODate;
  },
  async call<M extends CdeCallMethod>(
    method: M,
    args: Parameters<CdeApi[M]>,
  ): Promise<Awaited<ReturnType<CdeApi[M]>>> {
    const res = (await ipcRenderer.invoke('cde:call', method, args)) as IpcCallResult;
    if (!res.ok) throw new Error(res.error);
    return res.value as Awaited<ReturnType<CdeApi[M]>>;
  },
  on(listener: (event: DbEvent) => void): () => void {
    const handler = (_event: IpcRendererEvent, payload: DbEvent) => listener(payload);
    ipcRenderer.on('cde:event', handler);
    return () => ipcRenderer.removeListener('cde:event', handler);
  },
  pathForFile(file: File): string {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return file.name;
    }
  },
};

contextBridge.exposeInMainWorld('cde', bridge);
