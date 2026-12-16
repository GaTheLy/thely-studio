import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { outputMoveEffects } from '../domain/moves';
import type { AgentActivity, RemovedRows } from '../api/types';
import { applyItemOp, type ItemOp } from '../domain/items';
import type { AgentProviderId, Db, ID, ISODate, ISODateTime, Settings, Stage } from '../domain/types';
import type { SocialIngestionRequest } from '../domain/social';
import { keys } from './keys';
import { useAgentButton } from './useAgentButton';

/** The whole db; components select what they need. Shared cache, one fetch. */
export function useDb<T = Db>(select?: (db: Db) => T) {
  return useQuery({ queryKey: keys.snapshot, queryFn: () => api.getSnapshot(), select });
}

export const useToday = () => api.today();

export const usePieces = () => useDb((db) => Object.values(db.pieces));
export const useOutputs = () => useDb((db) => Object.values(db.outputs));
export const useSettings = () => useDb((db) => db.settings);
/** Newest first. */
export const useChanges = () => useDb((db) => Object.values(db.changes).reverse());

export function useThread(thread: string) {
  return useQuery({ queryKey: keys.thread(thread), queryFn: () => api.getThread(thread) });
}

export function useLocalApiStatus() {
  return useQuery({ queryKey: ['local-api'] as const, queryFn: () => api.getLocalApiStatus(), staleTime: Infinity });
}

export function useAgentStatus() {
  return useQuery({ queryKey: ['agent-status'] as const, queryFn: () => api.getAgentStatus(), staleTime: 10_000 });
}

/** "idle" or "working" for a thread, pushed by the agent. */
export function useAgentState(thread: string) {
  return useQuery({ queryKey: keys.agentState(thread), queryFn: () => 'idle' as 'idle' | 'working', initialData: 'idle', staleTime: Infinity });
}

/** Plain-English live step while a turn is running ("Thinking…", "Moving a post…", "Writing a reply…"). */
export function useAgentActivity(thread: string) {
  return useQuery({ queryKey: keys.activity(thread), queryFn: () => null as AgentActivity | null, initialData: null, staleTime: Infinity });
}

// Writes. The subscription in queryClient.ts invalidates after each one, so these only call the api.
export const useUndoChange = () => useMutation({ meta: { handlesError: true }, mutationFn: (id: string) => api.undoChange(id) });
/** Waits for the fresh data before callers move on, so a page opened next (first run) never starts from the old db. */
export function useResetDemo() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (mode: 'seed' | 'empty') => api.resetDemo(mode), onSuccess: () => qc.refetchQueries({ queryKey: keys.all }) });
}
export const useSendMessage = () =>
  useMutation({
    mutationFn: (v: { thread: string; text: string; retryMessageId?: ID }) =>
      api.sendMessage(v.thread, v.text, v.retryMessageId ? { retryMessageId: v.retryMessageId } : undefined),
  });

/** Writes that should show at once (drags). The cache updates now; the db event confirms it. */
export function useOptimistic<V>(fn: (v: V) => Promise<unknown>, apply: (db: Db, v: V) => void, scope?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    // Writes with the same scope reach the backend in the order they were made.
    ...(scope ? { scope: { id: scope } } : {}),
    onMutate: async (v: V) => {
      await qc.cancelQueries({ queryKey: keys.snapshot });
      const prev = qc.getQueryData<Db>(keys.snapshot);
      if (prev) {
        const next = structuredClone(prev);
        apply(next, v);
        qc.setQueryData(keys.snapshot, next);
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(keys.snapshot, ctx.prev),
  });
}

export const useMoveOutput = () =>
  useOptimistic(
    (v: { id: ID; to: ISODateTime | null }) => api.moveOutput(v.id, v.to),
    (db, v) => {
      const fx = outputMoveEffects(db, v.id, v.to);
      db.outputs[v.id] = { ...fx.output, ...fx.outputPatch };
      if (fx.piece && fx.piecePatch) db.pieces[fx.piece.id] = { ...fx.piece, ...fx.piecePatch };
    },
  );

export const useMoveBlock = () =>
  useOptimistic(
    (v: { id: ID; date: ISODate; time?: string | null }) => api.moveBlock(v.id, v.date, v.time),
    (db, v) => {
      const b = db.blocks[v.id];
      if (b) db.blocks[v.id] = { ...b, date: v.date, ...(v.time === undefined ? {} : { time: v.time ?? undefined }) };
    },
  );

export const useMoveStage = () =>
  useOptimistic(
    (v: { id: ID; stage: Stage }) => api.moveStage(v.id, v.stage),
    (db, v) => {
      const p = db.pieces[v.id];
      if (p) db.pieces[v.id] = { ...p, stage: v.stage };
    },
  );

export const useToggleTask = () =>
  useOptimistic(
    (id: ID) => api.toggleTask(id),
    (db, id) => {
      const t = db.tasks[id];
      if (t) db.tasks[id] = { ...t, done: !t.done };
    },
  );

export const useAddOutput = () => useMutation({ mutationFn: (v: { pieceId: ID; output: Parameters<typeof api.addOutput>[1] }) => api.addOutput(v.pieceId, v.output) });
export const useRemoveOutput = () => useMutation({ mutationFn: (id: ID) => api.removeOutput(id) });

export const useStopAgent = () => useMutation({ mutationFn: (thread: string) => api.stopAgent(thread) });
export const useDeleteThread = () => useMutation({ mutationFn: (thread: string) => api.deleteThread(thread) });

// Removals and their Undo; thumbnails and settings. Ideas, lists and the agent's cards are in useIdeas.
export const useRemovePieces = () => useMutation({ mutationFn: (ids: ID[]) => api.removePieces(ids) });
/** The Undo for a removal: puts back the rows it returned. */
export const useRestoreRows = () => useMutation({ mutationFn: (rows: RemovedRows) => api.restoreRows(rows) });
/** A change to one thumbnail concept: shows at once, applied to the concepts as they are now. */
export const useEditThumbnails = () =>
  useOptimistic(
    (v: { outputId: ID; op: ItemOp<NonNullable<Db['outputs'][string]['thumbnails']>[number]> }) => api.editThumbnails(v.outputId, v.op),
    (db, v) => {
      const o = db.outputs[v.outputId];
      if (o) db.outputs[v.outputId] = { ...o, thumbnails: applyItemOp(o.thumbnails ?? [], v.op) };
    },
    'thumbnails',
  );
export const useUpdateSettings = () =>
  useOptimistic(
    (patch: Partial<Settings>) => api.updateSettings(patch),
    (db, patch) => {
      db.settings = { ...db.settings, ...patch };
    },
  );

// Pieces: script and shot list (M5)
type Block = Db['scripts'][string]['blocks'][number];
type ShotRow = Db['shots'][string];
const patchBlocks = (db: Db, pieceId: ID, fn: (bs: Block[]) => Block[]) => {
  const s = db.scripts[pieceId];
  if (s) db.scripts[pieceId] = { ...s, blocks: fn(s.blocks) };
};

export const useUpdatePiece = () =>
  useOptimistic(
    (v: { id: ID; patch: Partial<Db['pieces'][string]> }) => api.updatePiece(v.id, v.patch),
    (db, v) => {
      const p = db.pieces[v.id];
      if (p) db.pieces[v.id] = { ...p, ...v.patch };
    },
  );
export const useSetScriptStyle = () =>
  useOptimistic(
    (v: { pieceId: ID; style: Db['pieces'][string]['scriptStyle'] }) => api.setScriptStyle(v.pieceId, v.style),
    (db, v) => {
      const p = db.pieces[v.pieceId];
      if (p) db.pieces[v.pieceId] = { ...p, scriptStyle: v.style };
    },
  );
export const useUpdateScriptBlock = () =>
  useOptimistic(
    (v: { pieceId: ID; blockId: ID; patch: Partial<Block> }) => api.updateScriptBlock(v.pieceId, v.blockId, v.patch),
    (db, v) => patchBlocks(db, v.pieceId, (bs) => bs.map((b) => (b.id === v.blockId ? { ...b, ...v.patch, author: 'user', userEdited: true } : b))),
  );
export const useInsertScriptBlock = () => useMutation({ mutationFn: (v: { pieceId: ID; afterId: ID | null; block?: Partial<Block> }) => api.insertScriptBlock(v.pieceId, v.afterId, v.block) });
export const useDeleteScriptBlock = () =>
  useOptimistic(
    (v: { pieceId: ID; blockId: ID }) => api.deleteScriptBlock(v.pieceId, v.blockId),
    (db, v) => patchBlocks(db, v.pieceId, (bs) => bs.filter((b) => b.id !== v.blockId)),
  );
export const useReorderScriptBlocks = () =>
  useOptimistic(
    (v: { pieceId: ID; ids: ID[] }) => api.reorderScriptBlocks(v.pieceId, v.ids),
    (db, v) =>
      patchBlocks(db, v.pieceId, (bs) => {
        const byId = new Map(bs.map((b) => [b.id, b]));
        return v.ids.flatMap((i) => byId.get(i) ?? []);
      }),
  );
export const useResolveSuggestion = () => useMutation({ mutationFn: (v: { kind: 'script' | 'shot'; id: ID; accept: boolean }) => api.resolveSuggestion(v.kind, v.id, v.accept) });
export const useReviewChanges = () => useMutation({ mutationFn: (v: { pieceId: ID; accept: boolean; ids?: ID[] }) => api.reviewChanges(v.pieceId, v.accept, v.ids) });
export const useReplaceScriptBlocks = () =>
  useOptimistic(
    (v: { pieceId: ID; blocks: Block[] }) => api.replaceScriptBlocks(v.pieceId, v.blocks),
    (db, v) => patchBlocks(db, v.pieceId, () => v.blocks),
  );
export const useRestoreVersion = () => useMutation({ mutationFn: (v: { pieceId: ID; version: number }) => api.restoreVersion(v.pieceId, v.version) });
export const useAddComment = () => useMutation({ mutationFn: (v: { pieceId: ID; blockId: ID; text: string; lines?: ID[] }) => api.addComment(v.pieceId, v.blockId, v.text, v.lines) });
export const useRemoveComment = () => useMutation({ mutationFn: (v: { pieceId: ID; blockId: ID; commentId: ID }) => api.removeComment(v.pieceId, v.blockId, v.commentId) });
export const useSendComment = () => useMutation({ mutationFn: (v: { pieceId: ID; blockId: ID; commentId: ID }) => api.sendComment(v.pieceId, v.blockId, v.commentId) });
export const usePickScriptHook = () => useMutation({ mutationFn: (v: { pieceId: ID; optionId: ID }) => api.pickScriptHook(v.pieceId, v.optionId) });
export const useMakeShotList = () => useAgentButton((pieceId: ID) => api.makeShotList(pieceId));
export const useUpsertShot = () =>
  useOptimistic(
    (v: Partial<ShotRow> & { pieceId: ID }) => api.upsertShot(v),
    (db, v) => {
      const s = v.id ? db.shots[v.id] : undefined;
      if (s) db.shots[s.id] = { ...s, ...v, userEdited: true };
    },
  );
export const useDeleteShot = () => useMutation({ mutationFn: (id: ID) => api.deleteShot(id) });
export const useReorderShots = () =>
  useOptimistic(
    (v: { pieceId: ID; ids: ID[] }) => api.reorderShots(v.pieceId, v.ids),
    (db, v) =>
      v.ids.forEach((id, i) => {
        const s = db.shots[id];
        if (s) db.shots[id] = { ...s, order: i + 1 };
      }),
  );
export const useKeepTake = () => useMutation({ mutationFn: (v: { shotId: ID; takeId: ID }) => api.keepTake(v.shotId, v.takeId) });

// Edit, publish kit, results (M6)
type OutputRow = Db['outputs'][string];
export const useUpdateOutput = () =>
  useOptimistic(
    (v: { id: ID; patch: Partial<OutputRow> }) => api.updateOutput(v.id, v.patch),
    (db, v) => {
      const o = db.outputs[v.id];
      if (o) db.outputs[v.id] = { ...o, ...v.patch };
    },
  );
export const useResolveOutputSuggestion = () => useMutation({ mutationFn: (v: { outputId: ID; accept: boolean }) => api.resolveOutputSuggestion(v.outputId, v.accept) });
export const useAddTask = () => useMutation({ mutationFn: (v: { pieceId: ID; title: string; due?: ISODateTime }) => api.addTask(v.pieceId, v.title, v.due) });
export const useResolveSlip = () => useAgentButton((v: { slipId: string; optionId: string }) => api.resolveSlip(v.slipId, v.optionId));
export const useSetReminders = () => useMutation({ meta: { handlesError: true }, mutationFn: (pieceId: ID) => api.setReminders(pieceId) });
export const useMarkPosted = () =>
  useOptimistic(
    (id: ID) => api.markPosted(id),
    (db, id) => {
      const o = db.outputs[id];
      if (o) db.outputs[id] = { ...o, status: 'posted' };
    },
  );
export const useEnterResult = () => useMutation({ mutationFn: (r: Db['results'][string]) => api.enterResult(r) });
export const useFixLinkOrder = () => useAgentButton((outputId: ID) => api.fixLinkOrder(outputId));
export const useReadScreenshot = () =>
  useAgentButton((v: { pieceId: ID; filePath?: string }) => api.readScreenshot(v.pieceId, v.filePath));

// Workspace and first run (M7)
export const useUpsertTopic = () => useMutation({ mutationFn: (t: Parameters<typeof api.upsertTopic>[0]) => api.upsertTopic(t) });
export const useDeleteTopic = () => useMutation({ mutationFn: (id: ID) => api.deleteTopic(id) });
export const useCheckResearch = () => useMutation({ mutationFn: () => api.checkResearch() });
export const useDeleteFind = () => useMutation({ mutationFn: (id: ID) => api.deleteFind(id) });
export const useClearUnusedFinds = () => useMutation({ mutationFn: () => api.clearUnusedFinds() });
export const useFinishFirstRun = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: Parameters<typeof api.finishFirstRun>[0]) => api.finishFirstRun(a),
    onSuccess: async () => {
      qc.setQueryData<Db>(keys.snapshot, (prev) =>
        prev ? { ...prev, settings: { ...prev.settings, firstRunDone: true } } : prev,
      );
      await qc.invalidateQueries({ queryKey: keys.snapshot });
    },
  });
};

// Footage: linked from the folder, never copied
export const useLinkClip = () => useMutation({ mutationFn: (v: { shotId: ID; fileName: string }) => api.linkClip(v.shotId, v.fileName) });
export const useUnlinkTake = () => useMutation({ mutationFn: (v: { shotId: ID; takeId: ID }) => api.unlinkTake(v.shotId, v.takeId) });
export const useMatchFiles = () => useMutation({ mutationFn: (pieceId: ID) => api.matchFiles(pieceId) });
export const useChooseFolder = () => useMutation({ mutationFn: (kind: 'video' | 'photo') => api.chooseFolder(kind) });
export const useChooseMediaFile = () => useMutation({ mutationFn: () => api.chooseMediaFile() });
export const useChooseReferenceFile = () => useMutation({ mutationFn: () => api.chooseReferenceFile() });
export const useLearnVoiceFromPiece = () => useMutation({ mutationFn: (pieceId: ID) => api.learnVoiceFromPiece(pieceId) });
export const useTogglePinVoiceExample = () => useMutation({ mutationFn: (id: ID) => api.togglePinVoiceExample(id) });
export const useDeleteVoiceExample = () => useMutation({ mutationFn: (id: ID) => api.deleteVoiceExample(id) });
export const usePhoneSyncStatus = () =>
  useQuery({ queryKey: ['phone-sync-status'], queryFn: () => api.getPhoneSyncStatus(), staleTime: 10_000 });
export const useStartPhonePairing = () => useMutation({ mutationFn: () => api.startPhonePairing() });
export const useUnpairPhone = () => useMutation({ mutationFn: () => api.unpairPhone() });
export const useSaveExport = () =>
  useMutation({ mutationFn: (file: { filename: string; mime: string; content: string }) => api.saveExport(file) });
export const useExportCapCutFolder = () => useMutation({ mutationFn: (pieceId: ID) => api.exportCapCutFolder(pieceId) });
export const usePrintHtml = () => useMutation({ mutationFn: (v: { title: string; html: string }) => api.printHtml(v.title, v.html) });

// BYO-AI Keychain keys & connection test
export const useAllProviderStatuses = () =>
  useQuery({ queryKey: ['all-provider-statuses'], queryFn: () => api.getAllProviderStatuses(), staleTime: 10_000 });
export const useProviderKeyStatus = (provider: AgentProviderId) =>
  useQuery({ queryKey: ['provider-key-status', provider], queryFn: () => api.getProviderKeyStatus(provider), staleTime: 5_000 });
export const useSaveProviderApiKey = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ provider, apiKey }: { provider: AgentProviderId; apiKey: string }) => api.saveProviderApiKey(provider, apiKey),
    onSuccess: (_res, vars) => {
      void qc.invalidateQueries({ queryKey: ['provider-key-status', vars.provider] });
      void qc.invalidateQueries({ queryKey: ['all-provider-statuses'] });
      void qc.invalidateQueries({ queryKey: ['agent-status'] });
      void qc.invalidateQueries({ queryKey: keys.snapshot });
    },
  });
};
export const useClearProviderApiKey = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (provider: AgentProviderId) => api.clearProviderApiKey(provider),
    onSuccess: (_res, provider) => {
      void qc.invalidateQueries({ queryKey: ['provider-key-status', provider] });
      void qc.invalidateQueries({ queryKey: ['all-provider-statuses'] });
      void qc.invalidateQueries({ queryKey: ['agent-status'] });
    },
  });
};
export const useTestProviderConnection = () =>
  useMutation({ mutationFn: (provider: AgentProviderId) => api.testProviderConnection(provider) });
export const useLoginProviderCli = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (provider: AgentProviderId) => api.loginProviderCli(provider),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['all-provider-statuses'] });
      void qc.invalidateQueries({ queryKey: ['agent-status'] });
      void qc.invalidateQueries({ queryKey: ['provider-models'] });
    },
  });
};
export const useCancelProviderCliLogin = () =>
  useMutation({ mutationFn: (provider: AgentProviderId) => api.cancelProviderCliLogin(provider) });
export const useProviderModels = (provider: AgentProviderId, mode: 'plan' | 'api-key') =>
  useQuery({
    queryKey: ['provider-models', provider, mode],
    queryFn: () => api.listProviderModels(provider),
    staleTime: 10 * 60 * 1000,
  });
export const useIngestSocialUrl = () =>
  useMutation({ mutationFn: (req: SocialIngestionRequest) => api.ingestSocialUrl(req) });
export const useSocialKeyStatus = () =>
  useQuery({
    queryKey: ['social-key-status'],
    queryFn: () => api.getSocialKeyStatus(),
    staleTime: 30_000,
  });
export const useSaveSocialApiKey = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (apiKey: string) => api.saveSocialApiKey(apiKey),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['social-key-status'] });
    },
  });
};
export const useClearSocialApiKey = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.clearSocialApiKey(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['social-key-status'] });
    },
  });
};
export const useTestSocialApiConnection = () =>
  useMutation({ mutationFn: () => api.testSocialApiConnection() });
