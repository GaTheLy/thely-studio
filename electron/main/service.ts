import { isCdeCallMethod } from '../../src/api/bridge';
import { createMockApi } from '../../src/api/mock';
import type { CdeApi } from '../../src/api/types';
import { createJsonStorage } from './jsonStorage';

export interface CdeServiceOptions {
  dataFilePath?: string;
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  initial?: 'seed' | 'empty';
  agentDelay?: [number, number];
}

export type IpcCallResult =
  | { ok: true; value: unknown }
  | { ok: false; error: string };

/**
 * Main-process backend service.
 * Owns the single Store, domain rules, named tools, and scripted agent.
 * Every renderer window (Mac and Phone) calls into this service over IPC.
 */
export function createCdeService(opts: CdeServiceOptions = {}) {
  const storage = opts.storage ?? (opts.dataFilePath ? createJsonStorage(opts.dataFilePath) : undefined);
  const api: CdeApi = createMockApi({
    storage,
    latency: [0, 0],
    agentDelay: opts.agentDelay,
    initial: opts.initial ?? 'empty',
  });

  async function dispatch(method: string, args: unknown[]): Promise<IpcCallResult> {
    if (!isCdeCallMethod(method)) {
      return { ok: false, error: `Unknown method: ${method}` };
    }
    try {
      const fn = api[method] as (...a: unknown[]) => Promise<unknown>;
      const value = await fn(...args);
      return { ok: true, value };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: message };
    }
  }

  return { api, dispatch };
}

export type CdeService = ReturnType<typeof createCdeService>;
