import { isCdeCallMethod } from '../../src/api/bridge';
import { createMockApi } from '../../src/api/mock';
import type { CdeApi, LocalApiStatus } from '../../src/api/types';
import { AGENT_TOOLS } from '../../src/domain/workspace';
import { createSqliteStore, type SqliteStore } from './db/sqliteStore';

export interface CdeServiceOptions {
  /** Path to the SQLite database file, or ':memory:' in tests. */
  dbPath?: string;
  initial?: 'seed' | 'empty';
  agentDelay?: [number, number];
  getLocalApiStatus?: () => LocalApiStatus;
}

export type IpcCallResult =
  | { ok: true; value: unknown }
  | { ok: false; error: string };

/**
 * Main-process backend service.
 * Owns the single SQLite Store, domain rules, named tools, and scripted agent.
 * Every renderer window (Mac and Phone) calls into this service over IPC.
 */
export function createCdeService(opts: CdeServiceOptions = {}) {
  const store: SqliteStore = createSqliteStore(opts.dbPath ?? ':memory:', opts.initial ?? 'empty');
  let statusProvider = opts.getLocalApiStatus;
  const api: CdeApi = createMockApi({
    store,
    latency: [0, 0],
    agentDelay: opts.agentDelay,
    initial: opts.initial ?? 'empty',
    getLocalApiStatus: () => statusProvider?.() ?? { running: false, toolCount: AGENT_TOOLS.length },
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

  return {
    api,
    store,
    dispatch,
    setLocalApiStatusProvider(fn: () => LocalApiStatus) {
      statusProvider = fn;
    },
    close: () => store.close(),
  };
}

export type CdeService = ReturnType<typeof createCdeService>;
