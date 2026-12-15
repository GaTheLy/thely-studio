import { isCdeCallMethod } from '../../src/api/bridge';
import { createMockApi } from '../../src/api/mock';
import type { AgentStatus, CdeApi, LocalApiStatus, PhonePairingInfo, PhoneSyncStatus } from '../../src/api/types';
import { AGENT_TOOLS } from '../../src/domain/workspace';
import type { AgentProvider } from './agent/provider';
import { createProviderRegistry, type ProviderRegistry } from './agent/registry';
import { serviceNow, serviceToday } from './clock';
import { createSqliteStore, type SqliteStore } from './db/sqliteStore';
import { checkTopicsNow } from './research/runner';

export interface CdeServiceOptions {
  /** Path to the SQLite database file, or ':memory:' in tests. */
  dbPath?: string;
  initial?: 'seed' | 'empty';
  agentDelay?: [number, number];
  getLocalApiStatus?: () => LocalApiStatus;
  chooseFolder?: CdeApi['chooseFolder'];
  chooseMediaFile?: CdeApi['chooseMediaFile'];
  chooseReferenceFile?: CdeApi['chooseReferenceFile'];
  saveExport?: CdeApi['saveExport'];
  exportCapCutFolder?: CdeApi['exportCapCutFolder'];
  printHtml?: CdeApi['printHtml'];
  prepareScreenshot?: (droppedPath?: string) => Promise<string | null>;
  agentProvider?: AgentProvider;
  providerRegistry?: ProviderRegistry;
}

export type IpcCallResult =
  | { ok: true; value: unknown }
  | { ok: false; error: string };

/**
 * Main-process backend service.
 * Owns the single SQLite Store, domain rules, named tools, and active ProviderRegistry
 * (Claude Code, OpenAI Codex, Google Antigravity — or scripted mock when CDE_AGENT=mock / in tests).
 */
export function createCdeService(opts: CdeServiceOptions = {}) {
  const store: SqliteStore = createSqliteStore(opts.dbPath ?? ':memory:', opts.initial ?? 'empty');
  let statusProvider = opts.getLocalApiStatus;
  let folderPicker = opts.chooseFolder;
  let mediaFilePicker = opts.chooseMediaFile;
  let referenceFilePicker = opts.chooseReferenceFile;
  let exportSaver = opts.saveExport;
  let capCutExporter = opts.exportCapCutFolder;
  let htmlPrinter = opts.printHtml;
  let screenshotPreparer = opts.prepareScreenshot;
  let phoneCompanion: {
    getStatus: () => PhoneSyncStatus;
    startPairing: () => Promise<PhonePairingInfo>;
    unpair: () => Promise<void>;
  } | undefined;
  let registry: ProviderRegistry | undefined =
    opts.providerRegistry ?? (opts.agentProvider ? createProviderRegistry({ claude: opts.agentProvider }) : undefined);

  const api: CdeApi = createMockApi({
    store,
    latency: [0, 0],
    agentDelay: opts.agentDelay,
    initial: opts.initial ?? 'empty',
    today: () => serviceToday(store),
    now: () => serviceNow(store),
    getLocalApiStatus: () => statusProvider?.() ?? { running: false, toolCount: AGENT_TOOLS.length },
    getAgentStatus: async (): Promise<AgentStatus> => {
      const { provider, mode, signedIn } = store.read().settings.agent;
      if (registry) return registry.checkStatus(provider, mode);
      return {
        provider: 'mock',
        installed: true,
        signedIn,
        mode,
        detail: 'Running the scripted offline agent (CDE_AGENT=mock).',
      };
    },
    getRealAgentRunner: () => {
      if (!registry) return undefined;
      const active = registry;
      return (thread, text, onActivity) => {
        const { provider, mode } = store.read().settings.agent;
        return active.runTurn(provider, { thread, prompt: text, mode, onActivity });
      };
    },
    stopRealAgent: (thread) => registry?.stop(thread),
    chooseFolder: (kind) => {
      if (!folderPicker) throw new Error('Folder picker is not available.');
      return folderPicker(kind);
    },
    chooseMediaFile: () => {
      if (!mediaFilePicker) throw new Error('File picker is not available.');
      return mediaFilePicker();
    },
    chooseReferenceFile: () => {
      if (!referenceFilePicker) throw new Error('Reference file picker is not available.');
      return referenceFilePicker();
    },
    saveExport: (file) => {
      if (!exportSaver) throw new Error('Export saving is not available.');
      return exportSaver(file);
    },
    exportCapCutFolder: (pieceId) => {
      if (!capCutExporter) throw new Error('CapCut folder export is only available in the Mac app.');
      return capCutExporter(pieceId);
    },
    printHtml: (title, html) => {
      if (!htmlPrinter) throw new Error('Printing is not available.');
      return htmlPrinter(title, html);
    },
    prepareScreenshot: (droppedPath) => (screenshotPreparer ? screenshotPreparer(droppedPath) : Promise.resolve(null)),
    getPhoneSyncStatus: () => phoneCompanion?.getStatus() ?? { running: false, paired: store.read().settings.phone.paired },
    startPhonePairing: () => {
      if (!phoneCompanion) throw new Error('Phone companion server is not available.');
      return phoneCompanion.startPairing();
    },
    unpairPhone: async () => {
      if (phoneCompanion) return phoneCompanion.unpair();
      store.write((tx) => {
        tx.db.settings = { ...tx.db.settings, phone: { ...tx.db.settings.phone, paired: false } };
      });
    },
    checkResearch: () => checkTopicsNow(store),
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
    setFileHandlers(handlers: {
      chooseFolder: CdeApi['chooseFolder'];
      chooseMediaFile?: CdeApi['chooseMediaFile'];
      chooseReferenceFile?: CdeApi['chooseReferenceFile'];
      saveExport: CdeApi['saveExport'];
      exportCapCutFolder?: CdeApi['exportCapCutFolder'];
      printHtml?: CdeApi['printHtml'];
      prepareScreenshot?: (droppedPath?: string) => Promise<string | null>;
    }) {
      folderPicker = handlers.chooseFolder;
      mediaFilePicker = handlers.chooseMediaFile;
      referenceFilePicker = handlers.chooseReferenceFile;
      exportSaver = handlers.saveExport;
      capCutExporter = handlers.exportCapCutFolder;
      htmlPrinter = handlers.printHtml;
      screenshotPreparer = handlers.prepareScreenshot;
    },
    setAgentProvider(next: AgentProvider | undefined) {
      registry = next ? createProviderRegistry({ claude: next }) : undefined;
    },
    setProviderRegistry(next: ProviderRegistry | undefined) {
      registry = next;
    },
    setPhoneCompanion(next: typeof phoneCompanion) {
      phoneCompanion = next;
    },
    close: () => store.close(),
  };
}

export type CdeService = ReturnType<typeof createCdeService>;
