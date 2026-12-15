import { isCdeCallMethod } from '../../src/api/bridge';
import { createMockApi } from '../../src/api/mock';
import type { AgentStatus, CdeApi, LocalApiStatus } from '../../src/api/types';
import { AGENT_TOOLS } from '../../src/domain/workspace';
import type { AgentProvider } from './agent/provider';
import { serviceNow, serviceToday } from './clock';
import { createSqliteStore, type SqliteStore } from './db/sqliteStore';

export interface CdeServiceOptions {
  /** Path to the SQLite database file, or ':memory:' in tests. */
  dbPath?: string;
  initial?: 'seed' | 'empty';
  agentDelay?: [number, number];
  getLocalApiStatus?: () => LocalApiStatus;
  chooseFolder?: CdeApi['chooseFolder'];
  saveExport?: CdeApi['saveExport'];
  agentProvider?: AgentProvider;
}

export type IpcCallResult =
  | { ok: true; value: unknown }
  | { ok: false; error: string };

/**
 * Main-process backend service.
 * Owns the single SQLite Store, domain rules, named tools, and active AgentProvider
 * (ClaudeProvider in Phase 3, or scripted mock when CDE_AGENT=mock / in tests).
 */
export function createCdeService(opts: CdeServiceOptions = {}) {
  const store: SqliteStore = createSqliteStore(opts.dbPath ?? ':memory:', opts.initial ?? 'empty');
  let statusProvider = opts.getLocalApiStatus;
  let folderPicker = opts.chooseFolder;
  let exportSaver = opts.saveExport;
  let provider: AgentProvider | undefined = opts.agentProvider;

  const api: CdeApi = createMockApi({
    store,
    latency: [0, 0],
    agentDelay: opts.agentDelay,
    initial: opts.initial ?? 'empty',
    today: () => serviceToday(store),
    now: () => serviceNow(store),
    getLocalApiStatus: () => statusProvider?.() ?? { running: false, toolCount: AGENT_TOOLS.length },
    getAgentStatus: async (): Promise<AgentStatus> => {
      const mode = store.read().settings.agent.mode;
      if (provider) return provider.checkStatus(mode);
      return {
        provider: 'mock',
        installed: true,
        signedIn: store.read().settings.agent.signedIn,
        mode,
        detail: 'Running the scripted offline agent (CDE_AGENT=mock).',
      };
    },
    getRealAgentRunner: () => {
      if (!provider) return undefined;
      const active = provider;
      return (thread, text, onActivity) =>
        active.runTurn({ thread, prompt: text, mode: store.read().settings.agent.mode, onActivity });
    },
    stopRealAgent: (thread) => provider?.stop(thread),
    chooseFolder: (kind) => {
      if (!folderPicker) throw new Error('Folder picker is not available.');
      return folderPicker(kind);
    },
    saveExport: (file) => {
      if (!exportSaver) throw new Error('Export saving is not available.');
      return exportSaver(file);
    },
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
    setFileHandlers(handlers: { chooseFolder: CdeApi['chooseFolder']; saveExport: CdeApi['saveExport'] }) {
      folderPicker = handlers.chooseFolder;
      exportSaver = handlers.saveExport;
    },
    setAgentProvider(next: AgentProvider | undefined) {
      provider = next;
    },
    close: () => store.close(),
  };
}

export type CdeService = ReturnType<typeof createCdeService>;
