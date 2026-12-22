import { isCdeCallMethod } from '../../src/api/bridge';
import { createMockApi } from '../../src/api/mock';
import type { AgentStatus, CdeApi, ConnectionTestResult, LocalApiStatus, PhonePairingInfo, PhoneSyncStatus, ProviderFullStatus, ProviderKeyStatus } from '../../src/api/types';
import type { AgentProviderId } from '../../src/domain/types';
import type { SocialIngestionRequest, SocialIngestionResult, SocialKeyStatus } from '../../src/domain/social';
import { AGENT_TOOLS } from '../../src/domain/workspace';
import { cancelCliBrowserLogin, startCliBrowserLogin } from './agent/cliAuth';
import { testDirectApiConnection } from './agent/directApiProvider';
import type { ApiKeyStore } from './agent/keyStore';
import { listLiveProviderModels } from './agent/models';
import type { AgentProvider } from './agent/provider';
import { createProviderRegistry, type ProviderRegistry } from './agent/registry';
import { serviceNow, serviceToday } from './clock';
import { createSqliteStore, type SqliteStore } from './db/sqliteStore';
import { createScrapeCreatorsProvider, testScrapeCreatorsKey } from './research/connectors/providers/scrapeCreatorsProvider';
import { createTikTokOembedProvider } from './research/connectors/providers/tiktokOembedProvider';
import { createSocialProviderRegistry } from './research/connectors/registry';
import { createSocialRepository } from './research/repositories/socialRepository';
import { checkTopicsNow } from './research/runner';
import { createSocialIngestionService } from './research/services/socialIngestionService';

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
  let keyStore: ApiKeyStore | undefined;
  let phoneCompanion: {
    getStatus: () => PhoneSyncStatus;
    startPairing: () => Promise<PhonePairingInfo>;
    unpair: () => Promise<void>;
  } | undefined;
  let registry: ProviderRegistry | undefined =
    opts.providerRegistry ?? (opts.agentProvider ? createProviderRegistry({ claude: opts.agentProvider }) : undefined);

  const socialRepository = createSocialRepository(store.orm);
  const socialRegistry = createSocialProviderRegistry([
    createScrapeCreatorsProvider(() => keyStore?.getSocialKey()),
    createTikTokOembedProvider(),
  ]);
  const socialService = createSocialIngestionService({
    registry: socialRegistry,
    repository: socialRepository,
    now: () => serviceNow(store),
  });

  const resolveEffectiveMode = async (providerId: AgentProviderId): Promise<'plan' | 'api-key'> => {
    const { mode, modes } = store.read().settings.agent;
    const preferred = modes?.[providerId] ?? mode;
    if (!keyStore || !registry) return preferred;
    const hasKey = Boolean(keyStore.getKey(providerId));
    if (preferred === 'api-key' && !hasKey) {
      const cliStatus = await registry.checkStatus(providerId, 'plan').catch(() => null);
      if (cliStatus?.installed && cliStatus.signedIn) return 'plan';
    }
    if (preferred === 'plan' && hasKey) {
      const cliStatus = await registry.checkStatus(providerId, 'plan').catch(() => null);
      if (cliStatus && !(cliStatus.installed && cliStatus.signedIn)) return 'api-key';
    }
    return preferred;
  };

  const api: CdeApi = createMockApi({
    store,
    latency: [0, 0],
    agentDelay: opts.agentDelay,
    initial: opts.initial ?? 'empty',
    today: () => serviceToday(store),
    now: () => serviceNow(store),
    getLocalApiStatus: () => statusProvider?.() ?? { running: false, toolCount: AGENT_TOOLS.length },
    getAgentStatus: async (): Promise<AgentStatus> => {
      const { provider, signedIn } = store.read().settings.agent;
      const activeId = provider ?? 'claude';
      const effectiveMode = await resolveEffectiveMode(activeId);
      if (registry) return registry.checkStatus(activeId, effectiveMode);
      return {
        provider: 'mock',
        installed: true,
        signedIn,
        mode: effectiveMode,
        detail: 'Running the scripted offline agent (CDE_AGENT=mock).',
      };
    },
    getRealAgentRunner: () => {
      if (!registry) return undefined;
      const active = registry;
      return async (thread, text, onActivity, image) => {
        const { provider, models, effort } = store.read().settings.agent;
        const activeId = provider ?? 'claude';
        const effectiveMode = await resolveEffectiveMode(activeId);
        return active.runTurn(activeId, {
          thread,
          prompt: text,
          mode: effectiveMode,
          model: models?.[activeId],
          effort,
          ...(image ? { image } : {}),
          onActivity,
        });
      };
    },
    stopRealAgent: (thread) => registry?.stop(thread),
    getAllProviderStatuses: async (): Promise<Record<AgentProviderId, ProviderFullStatus>> => {
      const ids: AgentProviderId[] = ['claude', 'codex', 'antigravity'];
      const entries = await Promise.all(
        ids.map(async (id): Promise<[AgentProviderId, ProviderFullStatus]> => {
          const cliStatus = registry
            ? await registry.checkStatus(id, 'plan')
            : { provider: id, installed: false, signedIn: false, mode: 'plan' as const, detail: 'Offline mock mode.' };
          const source = keyStore ? keyStore.getSource(id) : 'none';
          return [
            id,
            {
              cli: { installed: cliStatus.installed, signedIn: cliStatus.signedIn, detail: cliStatus.detail },
              apiKey: { hasKey: source !== 'none', source, masked: keyStore?.maskedKey(id) },
            },
          ];
        }),
      );
      return Object.fromEntries(entries) as Record<AgentProviderId, ProviderFullStatus>;
    },
    getProviderKeyStatus: async (provider: AgentProviderId): Promise<ProviderKeyStatus> => {
      if (!keyStore) return { hasKey: false, source: 'none' };
      const source = keyStore.getSource(provider);
      return { hasKey: source !== 'none', source, masked: keyStore.maskedKey(provider) };
    },
    saveProviderApiKey: async (provider: AgentProviderId, apiKey: string): Promise<ProviderKeyStatus> => {
      if (!keyStore) throw new Error('Keychain storage is only available in the Mac app.');
      keyStore.setKey(provider, apiKey);
      store.write((tx) => {
        const prev = tx.db.settings.agent;
        tx.db.settings = {
          ...tx.db.settings,
          agent: {
            ...prev,
            modes: { ...(prev.modes ?? {}), [provider]: 'api-key' },
          },
        };
      });
      return { hasKey: true, source: 'keychain', masked: keyStore.maskedKey(provider) };
    },
    clearProviderApiKey: async (provider: AgentProviderId): Promise<void> => {
      keyStore?.deleteKey(provider);
      store.write((tx) => {
        const prev = tx.db.settings.agent;
        tx.db.settings = {
          ...tx.db.settings,
          agent: {
            ...prev,
            modes: { ...(prev.modes ?? {}), [provider]: 'plan' },
          },
        };
      });
    },
    testProviderConnection: async (provider: AgentProviderId): Promise<ConnectionTestResult> => {
      const key = keyStore?.getKey(provider);
      if (key) {
        return testDirectApiConnection(provider, key);
      }
      if (!registry) return { ok: true, detail: 'Mock agent ready.' };
      const st = await registry.checkStatus(provider, 'plan');
      return { ok: st.installed && st.signedIn, detail: st.detail };
    },
    loginProviderCli: async (provider: AgentProviderId) => {
      const res = await startCliBrowserLogin(provider);
      if (res.ok && !keyStore?.getKey(provider)) {
        store.write((tx) => {
          const prev = tx.db.settings.agent;
          tx.db.settings = {
            ...tx.db.settings,
            agent: {
              ...prev,
              modes: { ...(prev.modes ?? {}), [provider]: 'plan' },
            },
          };
        });
      }
      return res;
    },
    cancelProviderCliLogin: async (provider: AgentProviderId) => {
      cancelCliBrowserLogin(provider);
    },
    listProviderModels: async (provider: AgentProviderId, force?: boolean) => {
      const effectiveMode = await resolveEffectiveMode(provider);
      return listLiveProviderModels(provider, effectiveMode, keyStore, { force });
    },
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
    ingestSocialUrl: (request: SocialIngestionRequest): Promise<SocialIngestionResult> =>
      socialService.ingestSocialUrl(request),
    getSocialKeyStatus: async (): Promise<SocialKeyStatus> => {
      if (!keyStore) return { provider: 'scrapecreators', hasKey: false, source: 'none' };
      const source = keyStore.getSocialKeySource();
      return {
        provider: 'scrapecreators',
        hasKey: source !== 'none',
        source,
        masked: keyStore.maskedSocialKey(),
      };
    },
    saveSocialApiKey: async (apiKey: string): Promise<SocialKeyStatus> => {
      if (!keyStore) throw new Error('Keychain storage is only available in the Mac app.');
      const check = await testScrapeCreatorsKey(apiKey);
      if (!check.ok) throw new Error(check.detail);
      keyStore.setSocialKey(apiKey);
      return {
        provider: 'scrapecreators',
        hasKey: true,
        source: 'keychain',
        masked: keyStore.maskedSocialKey(),
      };
    },
    clearSocialApiKey: async (): Promise<void> => {
      keyStore?.deleteSocialKey();
    },
    testSocialApiConnection: async (): Promise<ConnectionTestResult> => {
      const key = keyStore?.getSocialKey();
      if (!key) return { ok: false, detail: 'No ScrapeCreators API key saved yet.' };
      const res = await testScrapeCreatorsKey(key);
      return { ok: res.ok, detail: res.detail };
    },
    onDeleteThread: (thread: string) => {
      store.clearAgentSession(thread);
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
    socialService,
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
    setKeyStore(next: ApiKeyStore | undefined) {
      keyStore = next;
    },
    setPhoneCompanion(next: typeof phoneCompanion) {
      phoneCompanion = next;
    },
    /** For quitting: stops running turns and waits (2 s at most) until their replies are saved. */
    async stopAllTurns(): Promise<void> {
      const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
      await Promise.race([registry?.stopAll(), pause(2_000)]);
      await pause(0); // the reply is saved just after its turn ends
    },
    turnsRunning: () => (registry?.running() ?? 0) > 0,
    close: () => store.close(),
  };
}

export type CdeService = ReturnType<typeof createCdeService>;
