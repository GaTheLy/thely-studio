import type { AgentChange, AgentProviderId, ChatMessage, ISODate, ISODateTime } from '../../domain/types';
import type { SocialIngestionRequest, SocialIngestionResult, SocialKeyStatus } from '../../domain/social';
import { AGENT_TOOLS, modelsForProvider, type ModelOption } from '../../domain/workspace';
import type { AgentActivity, AgentStatus, CdeApi, ConnectionTestResult, LocalApiStatus, PhonePairingInfo, PhoneSyncStatus, ProviderFullStatus, ProviderKeyStatus, ResearchCheckResult } from '../types';
import { createAgent } from './agent';
import { MOCK_TODAY, mockNow } from './clock';
import { createStore, newId, type Store } from './store';
import { resolveSlip } from './tools';
import { setShotList } from './toolsScript';
import { fixLinkOrder, readScreenshot } from './toolsPublish';
import { chooseFolder } from './folders';
import { userWrites } from './writes';
import { ideaWrites } from './writesIdeas';
import { phoneWrites } from './writesPhone';

export interface MockOptions {
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  /** ms range for every call, so loading states are real. [0, 0] in tests. */
  latency?: [number, number];
  /** ms range before the agent replies. */
  agentDelay?: [number, number];
  today?: ISODate | (() => ISODate);
  now?: () => ISODateTime;
  /** Optional pre-built store (e.g. SQLite in Electron's main process). */
  store?: Store;
  /** What a brand-new empty storage starts with. Browser demo: 'seed'; Mac app: 'empty'. */
  initial?: 'seed' | 'empty';
  /** Optional status provider for the local HTTP API (Mac app only). */
  getLocalApiStatus?: () => LocalApiStatus;
  /** Optional status provider for the real agent (Mac app only). */
  getAgentStatus?: () => Promise<AgentStatus>;
  /** Optional real agent turn runner (Mac app only; returns undefined to fall back to scripted mock). */
  getRealAgentRunner?: () => ((thread: string, text: string, onActivity: (a: AgentActivity) => void, image?: string) => Promise<{ text: string; changeIds: string[]; usage?: ChatMessage['usage'] }>) | undefined;
  /** Optional real agent stop handler. */
  stopRealAgent?: (thread: string) => void;
  /** Optional cleanup hook when a chat thread is deleted (clears persisted CLI session ID). */
  onDeleteThread?: (thread: string) => void;
  /** Optional BYO-AI API key handlers (Electron safeStorage Keychain). */
  getAllProviderStatuses?: () => Promise<Record<AgentProviderId, ProviderFullStatus>>;
  getProviderKeyStatus?: (provider: AgentProviderId) => Promise<ProviderKeyStatus>;
  saveProviderApiKey?: (provider: AgentProviderId, apiKey: string) => Promise<ProviderKeyStatus>;
  clearProviderApiKey?: (provider: AgentProviderId) => Promise<void>;
  testProviderConnection?: (provider: AgentProviderId) => Promise<ConnectionTestResult>;
  loginProviderCli?: (provider: AgentProviderId) => Promise<ConnectionTestResult>;
  cancelProviderCliLogin?: (provider: AgentProviderId) => Promise<void>;
  listProviderModels?: (provider: AgentProviderId, force?: boolean) => Promise<ModelOption[]>;
  ingestSocialUrl?: (request: SocialIngestionRequest) => Promise<SocialIngestionResult>;
  getSocialKeyStatus?: () => Promise<SocialKeyStatus>;
  saveSocialApiKey?: (apiKey: string) => Promise<SocialKeyStatus>;
  clearSocialApiKey?: () => Promise<void>;
  testSocialApiConnection?: () => Promise<ConnectionTestResult>;
  /** Optional native folder picker override (Electron main process). */
  chooseFolder?: CdeApi['chooseFolder'];
  /** Optional native media file picker override (Electron main process). */
  chooseMediaFile?: CdeApi['chooseMediaFile'];
  /** Optional native voice reference document picker override (Electron main process). */
  chooseReferenceFile?: CdeApi['chooseReferenceFile'];
  /** Optional native save-export override (Electron main process). */
  saveExport?: CdeApi['saveExport'];
  /** Optional CapCut ordered folder exporter (Electron main process). */
  exportCapCutFolder?: CdeApi['exportCapCutFolder'];
  /** Optional native HTML print handler (Electron main process). */
  printHtml?: CdeApi['printHtml'];
  /** Optional screenshot picker/stager (Electron main process) returning a path relative to agent-workspace. */
  prepareScreenshot?: (droppedPath?: string) => Promise<string | null>;
  /** Optional Phone Companion server handlers (Electron main process). */
  getPhoneSyncStatus?: () => PhoneSyncStatus;
  startPhonePairing?: () => Promise<PhonePairingInfo>;
  unpairPhone?: () => Promise<void>;
  /** Optional real research feed checker (Electron main process). */
  checkResearch?: () => Promise<ResearchCheckResult>;
}

const sleep = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve());
const between = ([lo, hi]: [number, number]) => () => sleep(lo + Math.random() * (hi - lo));

export function createMockApi(opts: MockOptions = {}): CdeApi {
  const todayOpt = opts.today;
  const getToday: () => ISODate = typeof todayOpt === 'function' ? todayOpt : () => todayOpt ?? MOCK_TODAY;
  const getNow: () => ISODateTime = opts.now ?? mockNow;
  const store = opts.store ?? createStore(opts.storage, opts.initial);
  const wait = between(opts.latency ?? [150, 400]);
  const fastAgent = opts.agentDelay?.[1] === 0;
  const agent = createAgent(store, { think: between(opts.agentDelay ?? [600, 1200]), chunk: between(fastAgent ? [0, 0] : [250, 250]), step: between(fastAgent ? [0, 0] : [350, 650]), get today() { return getToday(); } });
  const writes = { ...userWrites(store), ...ideaWrites(store, getToday), ...phoneWrites(store) };
  /** Tracks the active turn generation per thread so an aborted earlier turn never clobbers a newer turn's live working state. */
  const activeTurn = new Map<string, number>();
  const delayed =
    <A extends unknown[], R>(fn: (...a: A) => R) =>
    async (...a: A): Promise<Awaited<R>> => {
      await wait();
      return await fn(...a);
    };

  /** Agent actions need the Mac awake, as on the real app where the agent runs there. */
  const awake = () => {
    if (store.read().meta.macAsleep) throw new Error('Your Mac is asleep. Wake it to do this.');
  };

  type RealRunner = NonNullable<ReturnType<NonNullable<MockOptions['getRealAgentRunner']>>>;
  /** The turn running now in each thread. */
  const runningTurn = new Map<string, Promise<void>>();
  const doRealTurn = async (runner: RealRunner, thread: string, prompt: string, turn: { image?: string; label?: string } = {}) => {
    const { image, label = 'Thinking…' } = turn;
    const turnId = (activeTurn.get(thread) ?? 0) + 1;
    activeTurn.set(thread, turnId);
    const isCurrent = () => activeTurn.get(thread) === turnId;
    const beforeMsgIds = new Set(Object.keys(store.read().messages));
    store.emit({ type: 'agent', thread, state: 'working' });
    store.emit({ type: 'activity', thread, activity: { phase: 'thinking', label } });
    try {
      const reply = await runner(thread, prompt, (activity) => {
        if (isCurrent()) store.emit({ type: 'activity', thread, activity });
      }, image);
      if (isCurrent() && (reply.text || reply.changeIds.length)) {
        store.write((tx) => {
          // If a tool posted an interactive hookPicker card during this turn, merge it onto
          // the final reply so it stays anchored at the bottom instead of scrolling off-screen.
          let hookPicker: ChatMessage['hookPicker'];
          const mergedChanges = [...reply.changeIds];
          for (const m of Object.values(tx.db.messages)) {
            if (!beforeMsgIds.has(m.id) && m.thread === thread && m.hookPicker) {
              hookPicker = m.hookPicker;
              for (const cid of m.changeIds) {
                if (!mergedChanges.includes(cid)) mergedChanges.push(cid);
              }
              tx.remove('messages', m.id);
            }
          }
          const id = newId('msg');
          tx.put('messages', id, {
            id,
            thread,
            role: 'agent',
            text: reply.text,
            changeIds: mergedChanges,
            ...(hookPicker ? { hookPicker } : {}),
            ...(reply.usage ? { usage: reply.usage } : {}),
            at: getNow(),
          });
        });
      }
    } catch (err) {
      if (isCurrent()) {
        const msg = err instanceof Error ? err.message : String(err);
        store.write((tx) => {
          const id = newId('msg');
          tx.put('messages', id, { id, thread, role: 'agent', text: msg, changeIds: [], failedPrompt: prompt, ...(image ? { failedImage: image } : {}), at: getNow() });
        });
      }
    } finally {
      if (isCurrent()) {
        store.emit({ type: 'activity', thread, activity: null });
        store.emit({ type: 'agent', thread, state: 'idle' });
      }
    }
  };

  /**
   * Runs one turn of the real AI and saves its reply. Every button and message that reaches the AI goes through
   * here. It replaces a turn already running in that thread.
   */
  const runRealTurn = (...args: Parameters<typeof doRealTurn>): Promise<void> => {
    const thread = args[1];
    const turn = doRealTurn(...args).finally(() => {
      if (runningTurn.get(thread) === turn) runningTurn.delete(thread);
    });
    runningTurn.set(thread, turn);
    return turn;
  };

  /** Answers messages sent while the Mac slept, oldest first. */
  const answerWaiting = async () => {
    const waiting = Object.values(store.read().messages).filter((m) => m.waiting).sort((a, b) => a.at.localeCompare(b.at));
    for (const { id } of waiting) {
      // Re-read: a sleep/wake while an earlier reply ran may have stopped or taken over this loop.
      if (store.read().meta.macAsleep) return;
      const m = store.read().messages[id];
      if (!m?.waiting) continue;
      store.write((tx) => tx.update('messages', id, { waiting: undefined }));
      const runner = opts.getRealAgentRunner?.();
      await (runner ? runRealTurn(runner, m.thread, m.text) : agent.reply(m.thread, m.text));
    }
  };

  agent.morning();
  // Messages left waiting when the app last closed, with the Mac awake now.
  if (!store.read().meta.macAsleep) void answerWaiting();

  /** Agent changes started from a button still show their receipt in the piece's conversation. */
  const announce = (pieceId: string | undefined, text: string, change: AgentChange) => {
    if (!pieceId) return change;
    store.write((tx) => {
      const id = newId('msg');
      tx.put('messages', id, { id, thread: `piece:${pieceId}`, role: 'agent', text, changeIds: [change.id], at: getNow() });
    });
    return change;
  };

  return {
    today: () => getToday(),
    getSnapshot: delayed(() => store.snapshot()),
    // Messages are append-only, so insertion order is conversation order.
    getThread: delayed((thread: string) => Object.values(store.snapshot().messages).filter((m) => m.thread === thread)),

    ...Object.fromEntries(Object.entries(writes).map(([k, fn]) => [k, delayed(fn as (...a: unknown[]) => unknown)])) as {
      [K in keyof typeof writes]: (...a: Parameters<(typeof writes)[K]>) => Promise<ReturnType<(typeof writes)[K]>>;
    },

    // Saving a line lets the agent check it for promises that need an after-posting task.
    updateScriptBlock: delayed((pieceId: string, blockId: string, patch: Parameters<typeof writes.updateScriptBlock>[2]) => {
      writes.updateScriptBlock(pieceId, blockId, patch);
      if (patch.audio !== undefined) void agent.lineChanged(pieceId, blockId);
    }),
    sendComment: delayed((pieceId: string, blockId: string, commentId: string) => {
      awake();
      const block = store.read().scripts[pieceId]?.blocks.find((b) => b.id === blockId);
      const comment = block?.comments?.find((c) => c.id === commentId);
      if (!block || !comment) throw new Error('That comment is gone.');
      const thread = `piece:${pieceId}`;
      const post = () =>
        store.write((tx) => {
          const id = newId('msg');
          tx.put('messages', id, { id, thread, role: 'user', text: `On "${block.audio}": ${comment.text}`, changeIds: [], at: getNow() });
        });
      store.write((tx) => {
        const script = tx.must('scripts', pieceId);
        tx.put('scripts', pieceId, { ...script, blocks: script.blocks.map((b) => (b.id === blockId ? { ...b, comments: b.comments?.map((c) => (c.id === commentId ? { ...c, sentToAgent: true } : c)) } : b)) });
      });
      const runner = opts.getRealAgentRunner?.();
      if (!runner) {
        post();
        void agent.comment(pieceId, blockId, commentId);
        return;
      }
      void (async () => {
        // Several comments can be sent while the AI works. Each gets its turn, so none cuts another off.
        // The wait stays in this function: a helper would resolve a tick later, and two comments could start at once.
        for (let turn = runningTurn.get(thread); turn; turn = runningTurn.get(thread)) await turn;
        const about = comment.lines?.length ? comment.lines : [blockId];
        const lines = (store.read().scripts[pieceId]?.blocks ?? []).filter((b) => about.includes(b.id)).map((b) => `- [${b.id}] ${b.audio}`);
        post();
        await runRealTurn(
          runner,
          thread,
          `I left a note on my script (pieceId ${pieceId}).\nThe note: "${comment.text}"\nIt is about:\n${lines.join('\n')}\n\nIf it asks for a change, use suggest_edit on those lines only. If it asks a question, answer it. If you can't tell what I want, change nothing and ask.`,
        );
      })();
    }),
    makeShotList: delayed((pieceId: string) => {
      const { change } = setShotList(store, pieceId);
      if (!change) throw new Error('There are no filming notes without a shot yet. Add a note to a line first.');
      return announce(pieceId, `I made shots from your filming notes: ${change.detail}. They're on the Shot list tab.`, change);
    }),
    // No mock delay first: the browser only opens its picker straight after the click.
    chooseFolder: (kind: 'video' | 'photo') => (opts.chooseFolder ? opts.chooseFolder(kind) : chooseFolder(kind)),
    chooseMediaFile: () => {
      if (opts.chooseMediaFile) return opts.chooseMediaFile();
      return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'video/*,image/*';
        input.onchange = () => {
          const f = input.files?.[0];
          resolve(f ? { name: f.name } : null);
        };
        input.oncancel = () => resolve(null);
        input.click();
      });
    },
    chooseReferenceFile: () => {
      if (opts.chooseReferenceFile) return opts.chooseReferenceFile();
      return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.txt,.md,.srt,.vtt,text/plain,text/markdown';
        input.onchange = () => {
          const f = input.files?.[0];
          if (!f) {
            resolve(null);
            return;
          }
          void f.text().then(
            (raw) => resolve({ name: f.name, text: raw.trim().slice(0, 3000) }),
            () => resolve(null),
          );
        };
        input.oncancel = () => resolve(null);
        input.click();
      });
    },
    saveExport: async (file) => {
      if (opts.saveExport) return opts.saveExport(file);
      const url = URL.createObjectURL(new Blob([file.content], { type: file.mime }));
      const a = Object.assign(document.createElement('a'), { href: url, download: file.filename });
      a.click();
      URL.revokeObjectURL(url);
      return { saved: true };
    },
    exportCapCutFolder: async (pieceId) => {
      if (opts.exportCapCutFolder) return opts.exportCapCutFolder(pieceId);
      return { saved: false, count: 0 };
    },
    printHtml: async (title, html) => {
      if (opts.printHtml) return opts.printHtml(title, html);
      const w = window.open('', '_blank', 'width=720,height=900');
      if (!w) return;
      w.document.write(`<title>${title.replace(/</g, '&lt;')}</title>${html}`);
      w.document.close();
      w.print();
    },
    checkResearch: delayed(async (): Promise<ResearchCheckResult> => {
      if (opts.checkResearch) return opts.checkResearch();
      const topics = Object.values(store.read().topics);
      const now = getNow();
      store.write((tx) => {
        for (const t of topics) {
          tx.update('topics', t.id, { lastCheckedAt: now });
        }
        tx.db.meta = { ...tx.db.meta, lastResearchCheck: now };
      });
      return { added: 0, checkedTopics: topics.length, errors: [] };
    }),
    fixLinkOrder: delayed((outputId: string) => {
      const change = fixLinkOrder(store, outputId);
      return announce(store.read().outputs[outputId]?.pieceId, `The ${change.summary} now ${change.detail.replace(', link task', ', and there is a task to add the link on')}.`, change);
    }),
    readScreenshot: delayed(async (pieceId: string, filePath?: string) => {
      const runner = opts.getRealAgentRunner?.();
      if (runner && opts.prepareScreenshot) {
        awake();
        const hasPosted = Object.values(store.read().outputs).some((o) => o.pieceId === pieceId && o.status === 'posted');
        if (!hasPosted) throw new Error('Mark at least one post as out before reading 48-hour numbers.');
        const stagedRelPath = await opts.prepareScreenshot(filePath);
        if (!stagedRelPath) return null;
        const thread = `piece:${pieceId}`;
        const prompt = `Read the attached 48-hour analytics screenshot for this piece (the file is ${stagedRelPath}). Look only at numbers actually visible in the image (views, likes, saves, comments, follows) and save them to the posted output they belong to using enter_results. Leave out any metric not visible; never guess. If you can't see the image, or can't tell which post it's for, save nothing and ask.`;
        store.write((tx) => {
          const id = newId('msg');
          tx.put('messages', id, { id, thread, role: 'user', text: 'Read 48-hour numbers from this screenshot', changeIds: [], at: getNow() });
        });
        void runRealTurn(runner, thread, prompt, { image: stagedRelPath, label: 'Reading your screenshot…' });
        return null;
      }
      const { change } = readScreenshot(store, pieceId);
      if (!change) throw new Error('Every post that has gone out already has its numbers.');
      return announce(pieceId, 'I read the 48-hour numbers from your screenshot. Check them against it; you can change any number on the Results tab.', change);
    }),
    // The pick is applied by the agent's tool; its receipt goes in the piece's conversation.
    resolveSlip: delayed((slipId: string, optionId: string) => {
      awake();
      const pieceId = store.read().tasks[slipId]?.pieceId;
      const change = resolveSlip(store, slipId, optionId, getToday());
      return announce(pieceId, `Done: ${change.detail.charAt(0).toLowerCase()}${change.detail.slice(1)}. Undo puts it all back.`, change);
    }),

    sendMessage: delayed((thread: string, text: string, options?: { retryMessageId?: string }) => {
      const asleep = !!store.read().meta.macAsleep;
      const image = options?.retryMessageId ? store.read().messages[options.retryMessageId]?.failedImage : undefined;
      store.write((tx) => {
        for (const m of Object.values(tx.db.messages)) {
          if (m.thread === thread && m.hookPicker && !m.hookPicker.resolved) {
            tx.update('messages', m.id, { hookPicker: { ...m.hookPicker, resolved: 'dismissed' } });
          }
        }
        if (options?.retryMessageId) {
          tx.remove('messages', options.retryMessageId);
        } else {
          const id = newId('msg');
          tx.put('messages', id, { id, thread, role: 'user', text, changeIds: [], at: getNow(), ...(asleep && { waiting: true as const }) });
        }
      });
      if (asleep) return;
      const runner = opts.getRealAgentRunner?.();
      if (runner) {
        void runRealTurn(runner, thread, text, { image });
        return;
      }
      void agent.reply(thread, text);
    }),
    setMacAsleep: delayed(async (asleep: boolean) => {
      if (asleep === !!store.read().meta.macAsleep) return;
      store.write(() => {
        store.read().meta.macAsleep = asleep || undefined;
      });
      if (!asleep) await answerWaiting();
    }),
    chooseOption: delayed((messageId: string, optionId: string) => {
      awake();
      const choice = store.read().messages[messageId]?.choice;
      if (!choice || choice.resolved) throw new Error('That choice is already made.');
      void agent.choose(messageId, optionId);
    }),
    stopAgent: delayed((thread: string) => {
      opts.stopRealAgent?.(thread);
      agent.stop(thread);
    }),
    deleteThread: delayed((thread: string) => {
      opts.stopRealAgent?.(thread);
      agent.stop(thread);
      opts.onDeleteThread?.(thread);
      store.write((tx) => {
        for (const [id, m] of Object.entries(tx.db.messages)) {
          if (m.thread === thread) tx.remove('messages', id);
        }
      });
    }),
    undoChange: delayed((id: string) => store.undo(id)),
    subscribe: (listener) => store.subscribe(listener),
    getLocalApiStatus: delayed(() => opts.getLocalApiStatus?.() ?? { running: false, toolCount: AGENT_TOOLS.length }),
    getAgentStatus: delayed(async (): Promise<AgentStatus> => {
      if (opts.getAgentStatus) return opts.getAgentStatus();
      const s = store.read().settings.agent;
      return {
        provider: 'mock',
        installed: true,
        signedIn: s.signedIn,
        mode: s.mode,
        detail: s.signedIn
          ? 'You signed in through Claude Code itself. TheLy never sees your login.'
          : 'Signed out. Open Claude Code and sign in there; TheLy picks it up.',
      };
    }),
    getAllProviderStatuses: delayed(async (): Promise<Record<AgentProviderId, ProviderFullStatus>> => {
      if (opts.getAllProviderStatuses) return opts.getAllProviderStatuses();
      const s = store.read().settings.agent;
      const mk = (id: AgentProviderId): ProviderFullStatus => ({
        cli: { installed: true, signedIn: id === (s.provider ?? 'claude') && s.signedIn, detail: 'Demo mode.' },
        apiKey: { hasKey: false, source: 'none' },
      });
      return { claude: mk('claude'), codex: mk('codex'), antigravity: mk('antigravity') };
    }),
    getProviderKeyStatus: delayed(async (provider: AgentProviderId): Promise<ProviderKeyStatus> => {
      if (opts.getProviderKeyStatus) return opts.getProviderKeyStatus(provider);
      return { hasKey: false, source: 'none' };
    }),
    saveProviderApiKey: delayed(async (provider: AgentProviderId, apiKey: string): Promise<ProviderKeyStatus> => {
      if (opts.saveProviderApiKey) return opts.saveProviderApiKey(provider, apiKey);
      return { hasKey: Boolean(apiKey.trim()), source: 'keychain', masked: 'demo…key' };
    }),
    clearProviderApiKey: delayed(async (provider: AgentProviderId): Promise<void> => {
      if (opts.clearProviderApiKey) return opts.clearProviderApiKey(provider);
    }),
    testProviderConnection: delayed(async (provider: AgentProviderId): Promise<ConnectionTestResult> => {
      if (opts.testProviderConnection) return opts.testProviderConnection(provider);
      return { ok: true, detail: `Demo mode connected (${provider}).` };
    }),
    loginProviderCli: delayed(async (provider: AgentProviderId): Promise<ConnectionTestResult> => {
      if (opts.loginProviderCli) return opts.loginProviderCli(provider);
      return { ok: true, detail: `Demo mode signed in (${provider}).` };
    }),
    cancelProviderCliLogin: delayed(async (provider: AgentProviderId): Promise<void> => {
      if (opts.cancelProviderCliLogin) return opts.cancelProviderCliLogin(provider);
    }),
    listProviderModels: delayed(async (provider: AgentProviderId, force?: boolean): Promise<ModelOption[]> => {
      if (opts.listProviderModels) return opts.listProviderModels(provider, force);
      return modelsForProvider(provider, store.read().settings.agent.mode);
    }),
    ingestSocialUrl: delayed(async (request: SocialIngestionRequest): Promise<SocialIngestionResult> => {
      if (opts.ingestSocialUrl) return opts.ingestSocialUrl(request);
      return {
        jobId: 'demo-job',
        status: 'requires_authorization',
        posts: [],
        postsRetrieved: 0,
        availableFields: [],
        unavailableFields: [{ field: 'all', reason: 'Live social URL ingestion is only available in the Mac desktop app.' }],
        message: 'Live social URL ingestion requires the Mac desktop app.',
        fetchedAt: getNow(),
      };
    }),
    getSocialKeyStatus: delayed(async (): Promise<SocialKeyStatus> => {
      if (opts.getSocialKeyStatus) return opts.getSocialKeyStatus();
      return { provider: 'scrapecreators', hasKey: false, source: 'none' };
    }),
    saveSocialApiKey: delayed(async (apiKey: string): Promise<SocialKeyStatus> => {
      if (opts.saveSocialApiKey) return opts.saveSocialApiKey(apiKey);
      return { provider: 'scrapecreators', hasKey: true, source: 'keychain', masked: `${apiKey.slice(0, 4)}…` };
    }),
    clearSocialApiKey: delayed(async (): Promise<void> => {
      if (opts.clearSocialApiKey) return opts.clearSocialApiKey();
    }),
    testSocialApiConnection: delayed(async (): Promise<ConnectionTestResult> => {
      if (opts.testSocialApiConnection) return opts.testSocialApiConnection();
      return { ok: true, detail: 'Demo mode connected (ScrapeCreators).' };
    }),
    getPhoneSyncStatus: delayed(async (): Promise<PhoneSyncStatus> => {
      if (opts.getPhoneSyncStatus) return opts.getPhoneSyncStatus();
      return { running: false, paired: store.read().settings.phone.paired };
    }),
    startPhonePairing: delayed(async (): Promise<PhonePairingInfo> => {
      if (opts.startPhonePairing) return opts.startPhonePairing();
      throw new Error('QR phone pairing is only available in the Mac app.');
    }),
    unpairPhone: delayed(async () => {
      if (opts.unpairPhone) return opts.unpairPhone();
      store.write((tx) => {
        tx.db.settings = { ...tx.db.settings, phone: { ...tx.db.settings.phone, paired: false } };
      });
    }),
    resetDemo: delayed((mode: 'seed' | 'empty') => {
      store.reset(mode);
      agent.morning();
    }),
  };
}
