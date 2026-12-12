import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { outputMoveEffects } from '../domain/moves';
import type { ResearchProgress } from '../api/types';
import type { Db, Format, ID, ISODate, ISODateTime, PlanSlot, Stage } from '../domain/types';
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
export const useResetDemo = () => useMutation({ mutationFn: (mode: 'seed' | 'empty') => api.resetDemo(mode) });
export const useSendMessage = () => useMutation({ mutationFn: (v: { thread: string; text: string }) => api.sendMessage(v.thread, v.text) });

/** Writes that should show at once (drags). The cache updates now; the db event confirms it. */
function useOptimistic<V>(fn: (v: V) => Promise<unknown>, apply: (db: Db, v: V) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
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

export const useCreatePiece = () => useMutation({ mutationFn: (v: { title: string; format: Format }) => api.createPiece(v) });

/** Live research progress for a thread, pushed by the agent; null when nothing is running. */
export function useResearchProgress(thread: string) {
  return useQuery({ queryKey: keys.progress(thread), queryFn: () => null as ResearchProgress | null, initialData: null, staleTime: Infinity });
}

export const useApprovePlan = () => useMutation({ mutationFn: (planId: ID) => api.approvePlan(planId) });
export const useChooseOption = () => useMutation({ mutationFn: (v: { messageId: ID; optionId: string }) => api.chooseOption(v.messageId, v.optionId) });
export const useStopAgent = () => useMutation({ mutationFn: (thread: string) => api.stopAgent(thread) });
export const useUpdatePlanSlot = () => useMutation({ mutationFn: (v: { planId: ID; slotId: ID; patch: Partial<PlanSlot> }) => api.updatePlanSlot(v.planId, v.slotId, v.patch) });
export const useAddPlanSlot = () => useMutation({ mutationFn: (v: { planId: ID; slot?: Partial<Omit<PlanSlot, 'id'>> }) => api.addPlanSlot(v.planId, v.slot) });
export const useRemovePlanSlot = () => useMutation({ mutationFn: (v: { planId: ID; slotId: ID }) => api.removePlanSlot(v.planId, v.slotId) });
export const useReorderPlanSlots = () =>
  useOptimistic(
    (v: { planId: ID; ids: ID[] }) => api.reorderPlanSlots(v.planId, v.ids),
    (db, v) => {
      const p = db.plans[v.planId];
      if (!p) return;
      const byId = new Map(p.slots.map((s) => [s.id, s]));
      db.plans[v.planId] = { ...p, slots: v.ids.flatMap((i) => byId.get(i) ?? []) };
    },
  );
