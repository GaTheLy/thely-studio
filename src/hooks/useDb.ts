import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { outputMoveEffects } from '../domain/moves';
import type { ProposalRowPatch, RemovedList, RemovedRows, ResearchProgress } from '../api/types';
import { applyItemOp, applyResearchChange, type ItemOp, type ResearchChange } from '../domain/items';
import type { ChatMessage, Db, ID, ISODate, ISODateTime, Settings, Stage } from '../domain/types';
import { keys } from './keys';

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

/** "idle" or "working" for a thread, pushed by the agent. */
export function useAgentState(thread: string) {
  return useQuery({ queryKey: keys.agentState(thread), queryFn: () => 'idle' as 'idle' | 'working', initialData: 'idle', staleTime: Infinity });
}

// Writes. The subscription in queryClient.ts invalidates after each one, so these only call the api.
export const useUndoChange = () => useMutation({ mutationFn: (id: string) => api.undoChange(id) });
/** Waits for the fresh data before callers move on, so a page opened next (first run) never starts from the old db. */
export function useResetDemo() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (mode: 'seed' | 'empty') => api.resetDemo(mode), onSuccess: () => qc.refetchQueries({ queryKey: keys.all }) });
}
export const useSendMessage = () => useMutation({ mutationFn: (v: { thread: string; text: string }) => api.sendMessage(v.thread, v.text) });

/** Writes that should show at once (drags). The cache updates now; the db event confirms it. */
function useOptimistic<V>(fn: (v: V) => Promise<unknown>, apply: (db: Db, v: V) => void, scope?: string) {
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

/** Live research progress for a thread, pushed by the agent; null when nothing is running. */
export function useResearchProgress(thread: string) {
  return useQuery({ queryKey: keys.progress(thread), queryFn: () => null as ResearchProgress | null, initialData: null, staleTime: Infinity });
}

export const useChooseOption = () => useMutation({ mutationFn: (v: { messageId: ID; optionId: Parameters<typeof api.chooseOption>[1] }) => api.chooseOption(v.messageId, v.optionId) });
/** Ticking shows at once; a new date or format waits for the work days to be redone. */
export function useUpdateProposalRow(thread: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { messageId: ID; rowId: ID; patch: ProposalRowPatch }) => api.updateProposalRow(v.messageId, v.rowId, v.patch),
    onMutate: async (v) => {
      const { ticked } = v.patch;
      if (ticked === undefined) return;
      await qc.cancelQueries({ queryKey: keys.thread(thread) });
      qc.setQueryData<ChatMessage[]>(keys.thread(thread), (list) =>
        list?.map((m) => (m.id === v.messageId && m.choice?.kind === 'proposal' ? { ...m, choice: { ...m.choice, rows: m.choice.rows.map((r) => (r.id === v.rowId ? { ...r, ticked } : r)) } } : m)),
      );
    },
    onError: () => qc.invalidateQueries({ queryKey: keys.thread(thread) }),
  });
}
export const useStopAgent = () => useMutation({ mutationFn: (thread: string) => api.stopAgent(thread) });

// Ideas (M4b) and Make it
export const useCreateIdea = () => useMutation({ mutationFn: (v: Parameters<typeof api.createIdea>[0]) => api.createIdea(v) });
export const useUpdateIdea = () => useMutation({ mutationFn: (v: { id: ID; patch: Parameters<typeof api.updateIdea>[1] }) => api.updateIdea(v.id, v.patch) });
export const useMakeIt = () => useMutation({ mutationFn: (v: Parameters<typeof api.makeIt>[0]) => api.makeIt(v) });
export const useRemovePieces = () => useMutation({ mutationFn: (ids: ID[]) => api.removePieces(ids) });
export const useRemoveIdea = () => useMutation({ mutationFn: (id: ID) => api.removeIdea(id) });
/** The Undo for a removal: puts back the rows it returned. */
export const useRestoreRows = () => useMutation({ mutationFn: (rows: RemovedRows) => api.restoreRows(rows) });
/** A change to one research line: shows at once, applied to the research as it is now. */
export const useEditResearch = () =>
  useOptimistic(
    (v: { ideaId: ID; change: ResearchChange }) => api.editResearch(v.ideaId, v.change),
    (db, v) => {
      const i = db.ideas[v.ideaId];
      if (i) db.ideas[v.ideaId] = { ...i, brief: applyResearchChange(i.brief, v.change) };
    },
    'research',
  );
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
export const useSetIdeaLists = () => useMutation({ mutationFn: (v: { ideaId: ID; listIds: ID[] }) => api.setIdeaLists(v.ideaId, v.listIds) });
export const useCreateList = () => useMutation({ mutationFn: (name: string) => api.createList(name) });
export const useRemoveList = () => useMutation({ mutationFn: (id: ID) => api.removeList(id) });
export const useRestoreList = () => useMutation({ mutationFn: (removed: RemovedList) => api.restoreList(removed) });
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
export const useMakeShotList = () => useMutation({ mutationFn: (pieceId: ID) => api.makeShotList(pieceId) });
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
export const useResolveSlip = () => useMutation({ mutationFn: (v: { slipId: string; optionId: string }) => api.resolveSlip(v.slipId, v.optionId) });
export const useSetReminders = () => useMutation({ mutationFn: (pieceId: ID) => api.setReminders(pieceId) });
export const useMarkPosted = () =>
  useOptimistic(
    (id: ID) => api.markPosted(id),
    (db, id) => {
      const o = db.outputs[id];
      if (o) db.outputs[id] = { ...o, status: 'posted' };
    },
  );
export const useEnterResult = () => useMutation({ mutationFn: (r: Db['results'][string]) => api.enterResult(r) });
export const useFixLinkOrder = () => useMutation({ mutationFn: (outputId: ID) => api.fixLinkOrder(outputId) });
export const useReadScreenshot = () => useMutation({ mutationFn: (pieceId: ID) => api.readScreenshot(pieceId) });

// Workspace and first run (M7)
export const useUpsertTopic = () => useMutation({ mutationFn: (t: Parameters<typeof api.upsertTopic>[0]) => api.upsertTopic(t) });
export const useDeleteTopic = () => useMutation({ mutationFn: (id: ID) => api.deleteTopic(id) });
export const useFinishFirstRun = () => useMutation({ mutationFn: (a: Parameters<typeof api.finishFirstRun>[0]) => api.finishFirstRun(a) });

// Footage: linked from the folder, never copied
export const useLinkClip = () => useMutation({ mutationFn: (v: { shotId: ID; fileName: string }) => api.linkClip(v.shotId, v.fileName) });
export const useUnlinkTake = () => useMutation({ mutationFn: (v: { shotId: ID; takeId: ID }) => api.unlinkTake(v.shotId, v.takeId) });
export const useMatchFiles = () => useMutation({ mutationFn: (pieceId: ID) => api.matchFiles(pieceId) });
export const useChooseFolder = () => useMutation({ mutationFn: (kind: 'video' | 'photo') => api.chooseFolder(kind) });
